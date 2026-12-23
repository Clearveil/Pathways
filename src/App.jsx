import { useState, useEffect, useMemo, useRef } from "react";
import { supabase, LOCAL_ONLY, CONFIG_ERROR } from "./lib/supabase.js";
import { today, EMPTY, migrate, uid, now } from "./lib/utils.js";
import { store } from "./lib/store.js";
import { mergeData, stampChanges } from "./lib/merge.js";
import { unsynced } from "./lib/unsynced.js";
import { offline, savedSignIn } from "./lib/offline.js";
import { css } from "./styles.js";
import Auth from "./components/Auth.jsx";
import Day from "./components/Day.jsx";
import Week from "./components/Week.jsx";
import Month from "./components/Month.jsx";
import Library from "./components/Library.jsx";
import Trends from "./components/Trends.jsx";
import Reports from "./components/Reports.jsx";
import Menu from "./components/Menu.jsx";
import DeleteAccount from "./components/DeleteAccount.jsx";
import Modal from "./components/Modal.jsx";
import { normalizePhone, formatPhone, MARKETING_CONSENT } from "./lib/phone.js";
import PlanImport from "./components/PlanImport.jsx";
import Diagnoses from "./components/Diagnoses.jsx";
import FoodMode from "./components/FoodMode.jsx";
import { Share, Sun, Moon, User, CloudCheck, CloudOff, Check, Drive, Upload, Download, Flask } from "./components/Icons.jsx";

const withDoses = (list, extra) => [...(list || []), ...extra.filter((r) => !(list || []).some((x) => x.id === r.id))];

// The gate. Nothing below renders until Supabase says who is signed in.
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [notice, setNotice] = useState("");           // shown on the sign-in page after an account is erased
  useEffect(() => {
    if (LOCAL_ONLY) { setSession({ user: { id: "local", email: "browser-only mode" } }); return; }
    if (!supabase) return;
    // With no signal, Supabase can't refresh an expired sign-in and reports
    // none, though it hasn't signed anyone out. Then the sign-in saved in
    // this browser says whose offline copy to show (see offline.js).
    const noSignal = (error) => !navigator.onLine || error?.name === "AuthRetryableFetchError" || /fetch|network/i.test(error?.message || "");
    // Supabase retries for a while before giving up on a bad connection, so
    // after 3 seconds without an answer the app opens from the saved sign-in
    // (if there is one) and takes the real one whenever it arrives.
    const slow = setTimeout(() => { const s = savedSignIn(); if (s) setSession((cur) => (cur === undefined ? s : cur)); }, 3000);
    supabase.auth.getSession().then(({ data, error }) => {
      clearTimeout(slow);
      setSession((cur) => data.session || (noSignal(error) && savedSignIn()) || (cur?.offline && noSignal(error) ? cur : null));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (!s && event === "INITIAL_SESSION") return;   // getSession above settles the first state
      setSession(s);
    });
    // Back online after opening offline: swap in the real, refreshed sign-in.
    const onOnline = () => supabase.auth.getSession().then(({ data }) => { if (data.session) setSession((cur) => (cur?.offline ? data.session : cur)); });
    window.addEventListener("online", onOnline);
    return () => { clearTimeout(slow); sub.subscription.unsubscribe(); window.removeEventListener("online", onOnline); };
  }, []);
  if (CONFIG_ERROR) return <div className="ht" style={{ padding: 30, maxWidth: 560, lineHeight: 1.5 }}><h2 style={{ marginTop: 0 }}>Pathways can't start</h2><p>{CONFIG_ERROR}</p></div>;
  if (session === undefined) return <div className="ht" style={{ padding: 30, color: "#8C8C8C" }}>Opening Pathways…</div>;
  if (!session) return <Auth notice={notice} />;
  // key= remounts the tracker if the user changes, so no state leaks between accounts.
  return <HealthTracker key={session.user.id} session={session} onDeleted={() => { setNotice("Your account and everything in it has been deleted."); setSession(null); }} />;
}

const PLAN_LABEL = { free: "Free", pro: "Pro" };

function HealthTracker({ session, onDeleted }) {
  const me = session.user.id;
  const [data, setData] = useState(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState("day");
  const [date, setDate] = useState(today());
  const [msg, setMsg] = useState("");
  const [dark, setDark] = useState(false);
  const [storageOk, setStorageOk] = useState(null);
  const [plan, setPlan] = useState("free");
  const [showPlan, setShowPlan] = useState(false);
  const [profile, setProfile] = useState({});                 // phone, marketing_texts
  const [contact, setContact] = useState(null);               // open "Phone & texts" form state
  const [foodOpen, setFoodOpen] = useState(false);             // "Food tracking" window: Simple or Detailed
  const [dxOpen, setDxOpen] = useState(false);                 // "Your diagnoses" window
  const [planImport, setPlanImport] = useState(false);
  const [dataModal, setDataModal] = useState(false);
  // Offline: `synced` turns true once the database has answered in this
  // session. Until then, what's on screen is this device's offline copy
  // (offlineAt says when it was last synced), and saves stay on the phone.
  const synced = useRef(false);
  const [offlineAt, setOfflineAt] = useState(null);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  // A new version of the app has arrived while it was in use (see main.jsx).
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => { const on = () => setUpdateReady(true); window.addEventListener("pathways:update-ready", on); return () => window.removeEventListener("pathways:update-ready", on); }, []);
  // Let any save under way finish first, so nothing just typed is lost.
  const applyUpdate = async () => {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      await new Promise((r) => setTimeout(r, 100));
      await Promise.race([store.settled ? store.settled() : Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]);
    } finally { window.location.reload(); }
  };

  const [deleting, setDeleting] = useState(false);            // "Delete my account" window
  const erasing = useRef(false);  // true while the account is being erased: hold all saves
  const missed = useRef(false);   // something tried to save meanwhile

  const [syncing, setSyncing] = useState(false);
  const pending = useRef(0);      // saves in flight; don't pull while pushing
  const dataRef = useRef(data);   // latest data for the resume listener
  dataRef.current = data;

  // Changes that couldn't be saved earlier are kept on this device. Once the
  // database answers, merge them back in and save them. Runs after every
  // successful load, not just the first, so a retry that succeeds never
  // hides them from the screen.
  const claimed = useRef(false);
  const recover = async (d) => {
    if (LOCAL_ONLY || !d) return;
    if (!claimed.current) { claimed.current = true; unsynced.claimOld(me, d, mergeData); }
    const pend = unsynced.data(me);
    if (pend) {
      const merged = mergeData(d, migrate(pend));
      setData(merged);
      try { await store.saveAll(merged, me); unsynced.setData(me, null); setMsg("Recovered changes that hadn't saved"); setTimeout(() => setMsg(""), 2500); } catch (e) {}
    }
    // Dose changes that couldn't be saved: try again, and keep any that
    // still fail on screen and on this device.
    const pd = unsynced.doses(me);
    if (pd.length) {
      const left = [];
      for (const r of pd) { try { await store.addDoseChange(r, me); } catch (e) { left.push(r); } }
      unsynced.setDoses(me, left);
      setData((x) => ({ ...x, doseChanges: withDoses(x.doseChanges, pd) }));
    }
  };

  // If a sync fails, try again on its own: soon at first, then every 30
  // seconds while the app is on screen. Coming back online or back into
  // view also syncs, so nobody has to tap to get connected.
  const retry = useRef({ n: 0, t: null });
  const retryLater = () => {
    clearTimeout(retry.current.t);
    const wait = [2, 5, 10, 20, 30][Math.min(retry.current.n, 4)] * 1000;
    retry.current.n += 1;
    retry.current.t = setTimeout(() => { if (document.visibilityState === "visible") refresh(true); }, wait);
  };

  // Pull the account's data from the database and replace what's on screen
  // if anything differs. Runs on open, when the app comes back to the
  // foreground or online, when the cloud icon is tapped, and on retries.
  const refresh = async (quiet = false) => {
    if (erasing.current) return;
    if (pending.current > 0) { if (retry.current.n) retryLater(); return; }
    setSyncing(true);
    try {
      const d = await store.load();
      if (d && JSON.stringify(d) !== JSON.stringify(dataRef.current)) setData(d);
      setStorageOk(true);
      synced.current = true; setOfflineAt(null);
      clearTimeout(retry.current.t); retry.current.n = 0;
      setMsg((m) => /^(Couldn't sync|Not saved yet|Dose change kept)/.test(m) ? "" : m); // connected again: drop the old warning
      if (!quiet) { setMsg("Up to date"); setTimeout(() => setMsg(""), 1200); }
      setSyncing(false);
      await recover(d);
      if (!LOCAL_ONLY) offline.write(me, { data: dataRef.current, syncedAt: new Date().toISOString() });
      return d;
    } catch (e) { console.error(e); setStorageOk(false); if (!quiet) setMsg(navigator.onLine ? `Couldn't sync — ${e.message || "database unreachable"}. Trying again on its own.` : "You're offline. Changes save on this phone and sync when you're back."); retryLater(); }
    setSyncing(false);
    return null;
  };

  useEffect(() => {
    (async () => {
      try { if ((await store.pref("theme")) === "dark") setDark(true); } catch (e) {}
      // A bad connection can take a long time to fail. After 4 seconds (or
      // straight away when the sign-in already came from this phone), open
      // from the copy on this phone; the sync carries on and takes over if
      // it gets through.
      const d = await Promise.race([refresh(true), new Promise((r) => setTimeout(() => r(null), session.offline ? 600 : 4000))]);
      const copy = !LOCAL_ONLY && !synced.current && offline.read(me);
      if (!d && copy?.data) {
        // No connection: show the copy on this phone, with anything changed
        // offline last time laid on top.
        let base = migrate(copy.data);
        const pend = unsynced.data(me);
        if (pend) base = mergeData(base, migrate(pend));
        setData(base); setOfflineAt(copy.syncedAt || "");
      }
      const useCopy = () => { if (copy?.profile) { setPlan(copy.profile.plan || "free"); setProfile(copy.profile); } };
      if (copy?.data) { useCopy(); store.profile().then((p) => { if (p) { if (p.plan) setPlan(p.plan); setProfile(p); offline.write(me, { profile: p }); } }).catch(() => {}); }
      else try { const p = await store.profile(); if (p?.plan) setPlan(p.plan); setProfile(p || {}); if (!LOCAL_ONLY && p) offline.write(me, { profile: p }); }
      catch (e) { useCopy(); }
      setLoaded(true);
    })();
    // A home-screen app is often resumed, not reopened, so the first load
    // can be hours old. Re-sync whenever the app comes back into view.
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - last < 5000) return; // ignore quick flips (share sheet, notifications)
      last = Date.now();
      refresh(true);
    };
    const onOnline = () => { setOnline(true); refresh(true); };
    const onOffline = () => setOnline(false);
    const onShow = (e) => { if (e.persisted) refresh(true); }; // reopened from the browser's page cache
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); window.removeEventListener("pageshow", onShow);
      clearTimeout(retry.current.t);
    };
  }, []);

  const offlineMsg = "Saved on this phone. It syncs when you're back online.";
  const save = async (changed) => {
    const prev = dataRef.current, next = stampChanges(prev, changed);
    const holding = !LOCAL_ONLY && (!synced.current || !navigator.onLine);
    // A removed day would come back when offline changes are merged in
    // (merging never deletes), so removing one waits for a connection.
    if (holding && next.entries.length < prev.entries.length) { setMsg("Removing a day needs a connection. Try again when you're back online."); setTimeout(() => setMsg(""), 3000); return; }
    setData(next);
    if (erasing.current) { missed.current = true; return; }
    if (holding) {
      // Not synced in this session yet: what's on screen is the offline
      // copy, so nothing is pushed until the database has answered. Kept on
      // the phone and merged in, newest change winning, once it does.
      const { changes, ...rest } = next;
      unsynced.setData(me, rest);
      offline.write(me, { data: next });
      setStorageOk(false); setMsg(offlineMsg); setTimeout(() => setMsg((m) => (m === offlineMsg ? "" : m)), 1600);
      retryLater();
      return;
    }
    pending.current += 1;
    try {
      await store.saveAll(next, me);
      if (!LOCAL_ONLY) unsynced.setData(me, null);
      setStorageOk(true); setMsg("Saved"); setTimeout(() => setMsg(""), 1200);
      if (!LOCAL_ONLY) offline.write(me, { data: next, syncedAt: new Date().toISOString() });
      if (next.interventions !== prev.interventions || next.foods !== prev.foods || next.measures !== prev.measures || next.symptoms !== prev.symptoms || next.sensitivities !== prev.sensitivities || next.entries.length < prev.entries.length) {
        store.loadChanges().then((changes) => setData((d) => ({ ...d, changes }))).catch(() => {});
      }
    } catch (e) {
      // Keep it on this device; it's merged back in and saved next time the app opens.
      if (!LOCAL_ONLY) { const { changes, ...rest } = next; unsynced.setData(me, rest); offline.write(me, { data: next }); }
      const noNet = !navigator.onLine || /fetch|network|load failed/i.test(e.message || "");
      setStorageOk(false); setMsg(noNet ? "No connection right now. Saved on this phone; it syncs when you're back." : `Not saved yet — kept on this device and saved once it reconnects (${e.message || "database unreachable"})`);
      retryLater();
    }
    pending.current -= 1;
  };

  // A dose change, with its reason, goes into its own append-only history.
  // Call it alongside the save() that changes the Index item's dose.
  const recordDoseChange = async (rec) => {
    const r = { ...rec, id: rec.id || uid(), createdAt: rec.createdAt || now() };
    setData((d) => ({ ...d, doseChanges: withDoses(d.doseChanges, [r]) }));
    pending.current += 1;
    try { await store.addDoseChange(r, me); }
    catch (e) {
      unsynced.setDoses(me, withDoses(unsynced.doses(me), [r]));
      setStorageOk(false); setMsg(`Dose change kept on this device and saved once it reconnects (${e.message || "database unreachable"})`);
      retryLater();
    }
    pending.current -= 1;
  };

  const openWindow = useMemo(() => {
    const i = data.interventions.find((x) => x.status === "testing");
    if (i) return { name: i.name, start: i.start };
    const f = data.foods.find((x) => x.status === "testing");
    if (f) return { name: f.name, start: f.lastTested };
    return null;
  }, [data]);
  const dayN = openWindow?.start ? Math.max(1, Math.round((new Date(today()) - new Date(openWindow.start)) / 864e5) + 1) : null;

  // strict: used before deleting an account, where a backup that quietly
  // left the reports out would be worse than an error.
  const exportJSON = async (strict) => {
    const reports = await store.listReports().catch((e) => { if (strict === true) throw e; return []; });
    const blob = new Blob([JSON.stringify({ ...data, reports }, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `pathways-${today()}.json`; a.click();
  };

  const importRef = useRef();
  const importJSON = (file) => {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = migrate(JSON.parse(rd.result));
        if (!d || typeof d !== "object" || !Array.isArray(d.entries)) throw new Error();
        // Last-write-wins by updatedAt — the same rule a server sync will use.
        const merge = (mine, theirs, key) => {
          const by = new Map(mine.map((x) => [x[key], x]));
          (theirs || []).forEach((t) => { const m = by.get(t[key]); if (!m || (t.updatedAt || "") > (m.updatedAt || "")) by.set(t[key], t); });
          return [...by.values()];
        };
        save(mergeData(data, d));
        (d.doseChanges || []).filter((r) => r.id && !(data.doseChanges || []).some((x) => x.id === r.id)).forEach(recordDoseChange);
        setMsg(`Imported ${(d.entries || []).length} days`);
      } catch (e) { setMsg("That file doesn't look like an export from this app"); }
    };
    rd.readAsText(file);
  };
  const pickImport = () => importRef.current.click();
  const goDay = (d) => { setDate(d); setView("day"); };
  const toggleTheme = async () => { const n = !dark; setDark(n); try { await store.pref("theme", n ? "dark" : "light"); } catch (e) {} };
  // Insights look at nutrition only in Detailed, and at calories only if shown.
  const nutrition = useMemo(() => (profile.food_mode === "detailed" ? { calories: !!profile.show_calories } : null), [profile.food_mode, profile.show_calories]);
  // Food tracking settings live on the account, so every device agrees.
  const saveFoodSetting = async (patch) => {
    await store.updateProfile(patch);
    const p = { ...profile, ...patch };
    setProfile(p); if (!LOCAL_ONLY) offline.write(me, { profile: p });
    setMsg("Saved"); setTimeout(() => setMsg(""), 1200);
  };
  // Phone & texts: optional number, and a separate opt-in for marketing
  // texts. Consent time is recorded when it's turned on, cleared when off.
  const openContact = () => setContact({ phone: formatPhone(profile.phone), texts: !!profile.marketing_texts, err: "" });
  const saveContact = async () => {
    const ph = normalizePhone(contact.phone);
    if (!ph.ok) return setContact({ ...contact, err: "That phone number doesn't look right. Use 10 digits, or include the country code with a +." });
    const texts = !!(ph.value && contact.texts);
    const patch = { phone: ph.value, marketing_texts: texts };
    if (texts !== !!profile.marketing_texts) patch.marketing_consent_at = texts ? new Date().toISOString() : null;
    try { await store.updateProfile(patch); setProfile({ ...profile, ...patch }); setContact(null); setMsg("Saved"); setTimeout(() => setMsg(""), 1200); }
    catch (e) { setContact({ ...contact, err: e.message || "Couldn't save." }); }
  };
  // Erase the account. Saves are held while it runs, so an autosave can't
  // write health data back to this device after it's been wiped. If it
  // fails, anything held is saved as normal.
  const deleteAccount = async (password) => {
    erasing.current = true; missed.current = false;
    try { await store.deleteAccount(password); }
    catch (e) {
      erasing.current = false;
      if (missed.current) save(dataRef.current);
      throw e;
    }
    onDeleted();
  };
  // Give a save that's under way a moment to reach the account first.
  const signOut = async () => {
    if (!supabase) return;
    await Promise.race([store.settled(), new Promise((r) => setTimeout(r, 4000))]);
    offline.clearAll();
    supabase.auth.signOut();
  };

  if (!loaded) return <div className="ht" style={{ padding: 30, color: "#8C8C8C" }}>Opening Pathways…</div>;

  // Connection state, as text on desktop and as an icon on phones.
  const isOffline = !LOCAL_ONLY && (!online || offlineAt != null);
  const statusText = syncing ? "Syncing…" : isOffline ? "Offline — changes save on this phone" : storageOk === false ? "Can't reach the database — retrying. Changes are kept on this device." : LOCAL_ONLY ? "Browser-only mode" : "Connected";
  const asOf = offlineAt ? new Date(offlineAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const StatusIcon = storageOk === false ? CloudOff : msg === "Saved" ? Check : LOCAL_ONLY ? Drive : CloudCheck;

  return (
    <div className={"ht" + (dark ? " dark" : "")}>
      <style>{css}</style>
      <header className="ht-top">
        <div className="ht-brand">
          <img className="brand-logo" src="/logo.png" alt="" />
          <span className="brand">Pathways</span>
          <h1>Health log</h1>
        </div>
        <div className="ht-tabs">
          {[["day","Day","Day"],["week","Week","Week"],["month","Month","Month"],["library","Index","Index"],["trends","Trends & insights","Trends"]].map(([k,l,s]) => (
            <button key={k} className={view === k ? "on" : ""} onClick={() => setView(k)}><span className="full">{l}</span><span className="short">{s}</span></button>
          ))}
        </div>
        <span className="ht-spacer" />
        <div className="ht-actions">
          {storageOk !== null && <button className="ht-link desk-only" onClick={() => refresh()} title="Sync now" style={storageOk === false ? { color: "var(--bad)" } : undefined}>{statusText}</button>}
          {storageOk !== null && <button className={"status-icon mob-only" + (storageOk === false ? " bad" : "") + (syncing ? " syncing" : "")} onClick={() => refresh()} title={syncing ? "Syncing…" : "Tap to sync"} aria-label="Sync now"><StatusIcon /></button>}
          <input ref={importRef} type="file" accept=".json" style={{ display: "none" }} onChange={(e) => { if (e.target.files[0]) importJSON(e.target.files[0]); e.target.value = ""; }} />
          <button className="ht-link desk-only" onClick={() => setDataModal(true)}>Import</button>
          <button className="ht-link desk-only" onClick={() => setDataModal(true)}>Export</button>
          <button className="ht-link desk-only" onClick={() => setView("reports")}>Reports</button>
          <Menu className="mob-only" icon={<Share />} label="Import or export">
            <button onClick={exportJSON}><Download /> Export everything<small>A JSON backup of all your data</small></button>
            <button onClick={() => setPlanImport(true)}><Upload /> Import a meal or workout plan<small>CSV, with a guide</small></button>
            <button onClick={pickImport}><Upload /> Restore a backup<small>A .json file exported from Pathways</small></button>
            <button onClick={() => setView("reports")}><Download /> Reports<small>A summary for your doctor or your records</small></button>
          </Menu>
          <button className="icon-btn" onClick={toggleTheme} title={dark ? "Light mode" : "Dark mode"} aria-label={dark ? "Light mode" : "Dark mode"}>{dark ? <Sun /> : <Moon />}</button>
          <Menu icon={<User />} text="Account" label="Account">
            <div className="menu-head">{session.user.email}<small>{PLAN_LABEL[plan] || plan} plan</small></div>
            <button onClick={() => setView("reports")}>Reports<small>Create, reopen or reprint</small></button>
            <button onClick={() => setFoodOpen(true)}>Food tracking<small>{profile.food_mode === "detailed" ? "Detailed" : "Simple"}</small></button>
            <button onClick={() => setDxOpen(true)}>Diagnoses<small>{(profile.diagnoses || []).length ? profile.diagnoses.join(", ") : "Optional"}</small></button>
            <button onClick={openContact}>Phone & texts<small>{profile.phone ? formatPhone(profile.phone) + (profile.marketing_texts ? " · texts on" : "") : "Not added"}</small></button>
            {!LOCAL_ONLY && <button onClick={() => setShowPlan(true)}>View plan</button>}
            {!LOCAL_ONLY && <button onClick={signOut}>Sign out</button>}
            <button className="danger" onClick={() => setDeleting(true)}>Delete my account</button>
          </Menu>
        </div>
      </header>
      {/* Messages float over the page instead of being inserted into it, so
          saving never pushes the content down and back up. */}
      <div className={"toast" + (msg ? " show" : "")} role="status" aria-live="polite">{msg}</div>
      <main className="ht-main">
        {updateReady && <div className="ht-update" role="status"><span>A new version of Pathways is ready.</span><button type="button" className="btn sm" onClick={applyUpdate}>Update</button></div>}
        {isOffline && <div className="ht-offline" role="status"><CloudOff /><span>Offline{asOf ? <> · showing your log as of {asOf}</> : null}. Changes save on this phone and sync when you're back.</span></div>}
        <div className={"ht-status" + (openWindow ? "" : " clear")}>
          {openWindow ? <Flask /> : <span className="dot" />}
          {openWindow ? <span>Testing <b>{openWindow.name}</b> — day {dayN}. Hold everything else steady until you call it.</span>
                      : <span className="status-line"><span className="desk-only">No open test. You're at baseline — a clean starting point for one change.</span><span className="mob-only">No open test — you're at baseline.</span></span>}
        </div>
        {view === "day" && <Day data={data} save={save} recordDoseChange={recordDoseChange} date={date} setDate={setDate} foodMode={profile.food_mode} showCalories={!!profile.show_calories} onCalories={(show_calories) => saveFoodSetting({ show_calories })} />}
        {view === "week" && <Week data={data} date={date} setDate={setDate} goDay={goDay} />}
        {view === "month" && <Month data={data} save={save} date={date} setDate={setDate} goDay={goDay} />}
        {view === "library" && <Library data={data} save={save} recordDoseChange={recordDoseChange} openWindow={openWindow} detailed={profile.food_mode === "detailed"} showCalories={!!profile.show_calories} />}
        {view === "trends" && <Trends data={data} dark={dark} nutrition={nutrition} />}
        {view === "reports" && <Reports data={data} me={LOCAL_ONLY ? "" : me} email={LOCAL_ONLY ? "" : session.user.email} diagnoses={profile.diagnoses || []} isOffline={isOffline} nutrition={nutrition} onBack={() => setView("day")} />}
      </main>
      <PlanImport data={data} save={save} open={planImport} onClose={() => setPlanImport(false)} onMessage={setMsg} />
      {dataModal && (
        <Modal title="Your data" onClose={() => setDataModal(false)}>
          <div className="csv-grid">
            <div>
              <h3><Download size={14} /> Export</h3>
              <p className="hint">Download everything, every day, food, supplement, and plan, as one JSON file. Keep it anywhere you like; it's yours, and it's the whole record. Do this whenever you want a copy outside the app.</p>
              <button className="btn" onClick={() => { exportJSON(); setDataModal(false); }}>Download backup</button>
            </div>
            <div>
              <h3><Upload size={14} /> Import</h3>
              <p className="hint">Bring in a Pathways backup: from another device, another account, or an older export. Days are matched by date and the newer version of each wins, so nothing you've logged since is lost.</p>
              <button className="btn" onClick={() => { setDataModal(false); pickImport(); }}>Choose backup file</button>
            </div>
          </div>
        </Modal>
      )}
      {contact && (
        <Modal title="Phone & texts" onClose={() => setContact(null)}>
          <label className="ht-field">Phone <span className="hint" style={{ marginTop: -4 }}>Optional. Used only to reach you about your account unless you tick the box below.</span>
            <input type="tel" autoComplete="tel" inputMode="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value, err: "" })} placeholder="(555) 123-4567" />
          </label>
          <label className={"consent" + (contact.phone.trim() ? "" : " disabled")}>
            <input type="checkbox" checked={contact.texts && !!contact.phone.trim()} disabled={!contact.phone.trim()} onChange={(e) => setContact({ ...contact, texts: e.target.checked })} />
            <span>{MARKETING_CONSENT}</span>
          </label>
          {contact.err && <p className="warn">{contact.err}</p>}
          <div className="day-actions">
            <button className="btn" onClick={saveContact}>Save</button>
            {profile.phone && <button className="ht-link" onClick={() => setContact({ ...contact, phone: "", texts: false })}>Remove number</button>}
          </div>
        </Modal>
      )}
      {foodOpen && <FoodMode current={profile.food_mode === "detailed" ? "detailed" : "simple"} showCalories={!!profile.show_calories} onCalories={(show_calories) => saveFoodSetting({ show_calories })} onClose={() => setFoodOpen(false)} onSave={async (food_mode) => { await saveFoodSetting({ food_mode }); setFoodOpen(false); }} />}
      {dxOpen && <Diagnoses current={profile.diagnoses || []} onClose={() => setDxOpen(false)} onSave={async (diagnoses) => {
        await store.updateProfile({ diagnoses });
        setProfile({ ...profile, diagnoses }); setDxOpen(false); setMsg("Saved"); setTimeout(() => setMsg(""), 1200);
      }} />}
      {deleting && <DeleteAccount onClose={() => setDeleting(false)} onBackup={() => exportJSON(true)} onDelete={deleteAccount} />}
      {showPlan && (
        <Modal title="Your plan" onClose={() => setShowPlan(false)}>
          <p style={{ margin: "0 0 6px" }}><b>{PLAN_LABEL[plan] || plan}</b> · {session.user.email}</p>
          <p className="hint" style={{ margin: 0 }}>Pathways is free while it's being built. When billing turns on, it will be $0.99 per person per month. Nothing changes for you until you're asked.</p>
        </Modal>
      )}
    </div>
  );
}
