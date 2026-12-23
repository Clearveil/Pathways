import { useEffect, useRef, useState } from "react";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, CartesianGrid } from "recharts";
import { today, addDays, uid, localDate } from "../lib/utils.js";
import { buildReport, reportCSV, fmtDay } from "../lib/report.js";
import { ownLine } from "../lib/measures.js";
import { activeSensitivities } from "../lib/sensitivities.js";
import { store } from "../lib/store.js";
import { reportPDF, saveFile } from "../lib/pdf.js";
import { offline } from "../lib/offline.js";
import { showAmount } from "../lib/nutrition.js";
import { InsightTable } from "./InsightCard.jsx";

// Reports: pick a date range, create a report, print it or save it as a PDF,
// or download the spreadsheet. Every report created is kept under "Your
// reports" with its full content, so a lost copy can always be reopened.

const RANGES = [["1M", 30], ["3M", 91], ["6M", 182], ["1Y", 365], ["All", "all"], ["Custom", "custom"]];

export default function Reports({ data, me, email, diagnoses = [], isOffline = false, nutrition, onBack }) {
  const first = data.entries.map((e) => e.date).sort()[0] || today();
  const [range, setRange] = useState("3M");
  const [custom, setCustom] = useState({ from: addDays(today(), -29), to: today() });
  const [title, setTitle] = useState("");
  // Starts from the copy on this phone (if any), so the list shows at once
  // even with a slow or no connection; the fresh list replaces it.
  const [list, setList] = useState(() => (me && offline.read(me)?.reports) || null);
  const [open, setOpen] = useState(null);     // report being viewed
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [withDx, setWithDx] = useState(true);
  const [withSens, setWithSens] = useState(true);
  const avoids = activeSensitivities(data).map((s) => s.name);

  // Saved reports are kept with the offline copy, so they open with no signal.
  useEffect(() => {
    store.listReports().then((l) => { setList(l); if (me) offline.write(me, { reports: l }); })
      .catch((e) => { const kept = me && offline.read(me)?.reports; if (kept) setList(kept); else { setList([]); setErr(e.message); } });
  }, []);

  const days = RANGES.find(([k]) => k === range)?.[1];
  const to = range === "Custom" ? custom.to : today();
  const from = range === "Custom" ? custom.from : days === "all" ? first : addDays(to, -(days - 1));
  const loggedInRange = data.entries.filter((e) => e.energy != null && e.date >= from && e.date <= to).length;

  const OFFLINE = "Creating a report needs a connection, so it can be kept safely. Saved reports still open offline.";
  const create = async () => {
    if (isOffline) return setErr(OFFLINE);
    setErr(""); setBusy(true);
    try {
      const content = buildReport(data, { from, to, title: title.trim(), email, diagnoses: withDx ? diagnoses : [], sensitivities: withSens ? avoids : [], nutrition });
      const r = { id: uid(), from, to, title: title.trim(), content, createdAt: new Date().toISOString() };
      await store.saveReport(r);
      setList((l) => { const next = [r, ...(l || [])]; if (me) offline.write(me, { reports: next }); return next; });
      setOpen(r);
      setTitle("");
    } catch (e) { setErr(!navigator.onLine || /fetch|network|load failed/i.test(e.message || "") ? OFFLINE : e.message || "Couldn't create the report."); }
    setBusy(false);
  };

  if (open) return <ReportView r={open} onBack={() => setOpen(null)} />;

  return (
    <>
      <div className="ht-nav">
        <button onClick={onBack} aria-label="Back">‹</button>
        <h2>Reports</h2>
      </div>
      <div className="card">
        <h3>New report</h3>
        <p className="hint" style={{ marginTop: 0 }}>A clear summary to bring to a doctor or practitioner, or keep for your records: how you've been, what changed, what you tested, and what the data shows.</p>
        <div className="range-row" role="group" aria-label="Report period">
          {RANGES.map(([k]) => <button key={k} type="button" className={range === k ? "on" : ""} onClick={() => setRange(k)} aria-pressed={range === k}>{k}</button>)}
        </div>
        {range === "Custom" && <div className="range-custom">
          <label>From <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} /></label>
          <label>To <input type="date" value={custom.to} min={custom.from} max={today()} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} /></label>
        </div>}
        <p className="hint">{fmtDay(from)} – {fmtDay(to)} · {loggedInRange} logged day{loggedInRange === 1 ? "" : "s"}</p>
        <label className="ht-field">Title <span className="hint" style={{ marginTop: -4 }}>Optional — e.g. "For Dr. Lee, March visit"</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Health report" maxLength={80} />
        </label>
        {diagnoses.length > 0 && <label className="check-line"><input type="checkbox" checked={withDx} onChange={(e) => setWithDx(e.target.checked)} /> Include my diagnoses ({diagnoses.join(", ")})</label>}
        {avoids.length > 0 && <label className="check-line"><input type="checkbox" checked={withSens} onChange={(e) => setWithSens(e.target.checked)} /> Include my food sensitivities ({avoids.join(", ")})</label>}
        {err && <p className="warn">{err}</p>}
        <button className="btn" onClick={create} disabled={busy || loggedInRange === 0}>{busy ? "Creating…" : loggedInRange === 0 ? "No logged days in this period" : "Create report"}</button>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <h3>Your reports</h3>
        {list == null ? <p className="hint">Loading…</p> : list.length === 0 ? <p className="empty">Reports you create are kept here, so you can reopen or reprint one any time.</p> : (
          <ul className="list report-list">
            {list.map((r) => (
              <li key={r.id} onClick={() => setOpen(r)} role="button">
                <span style={{ flex: 1 }}>{r.title || "Health report"}<span className="muted"> · {fmtDay(r.from, { month: "short", day: "numeric" })} – {fmtDay(r.to)}</span></span>
                <span className="muted" style={{ fontSize: 12 }}>made {fmtDay(localDate(r.createdAt), { month: "short", day: "numeric" })}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Viewing a report: save it as a PDF, print it, or download the spreadsheet.
// ---------------------------------------------------------------------------
function ReportView({ r, onBack }) {
  const c = r.content;
  const name = `pathways-report-${c.from}-to-${c.to}`;
  const stage = useRef(null);
  // "" | "making" | "ready" (made, but the phone wants another tap to share)
  const [pdf, setPdf] = useState({ state: "", file: null, err: "" });
  const downloadCSV = () => saveFile(new File([reportCSV(c)], `${name}.csv`, { type: "text/csv" }), c.title || "Health report");

  // While making, a hidden full-width copy of the report is on the page, so
  // a phone still gets a page-shaped PDF. Charts need a moment to size.
  useEffect(() => {
    if (pdf.state !== "making") return;
    let live = true;
    (async () => {
      try {
        if (document.fonts?.ready) await document.fonts.ready;
        await new Promise((res) => setTimeout(res, 400));
        if (!live || !stage.current) return;
        const file = await reportPDF(stage.current, `${name}.pdf`);
        if (!live) return;
        const res = await saveFile(file, c.title || "Health report");
        setPdf(res === "tap" ? { state: "ready", file, err: "" } : { state: "", file: null, err: "" });
      } catch (e) { console.error(e); if (live) setPdf({ state: "", file: null, err: `Couldn't make the PDF — ${e.message || "something went wrong"}. Print still works on a computer.` }); }
    })();
    return () => { live = false; };
  }, [pdf.state]);
  const sharePDF = async () => { await saveFile(pdf.file, c.title || "Health report"); setPdf({ state: "", file: null, err: "" }); };

  return (
    <>
      <div className="ht-nav no-print">
        <button onClick={onBack} aria-label="Back">‹</button>
        <h2>Report</h2>
        <span className="ht-spacer" />
        <div className="ht-tools">
          {pdf.state === "ready"
            ? <button className="btn sm" onClick={sharePDF}>Share PDF</button>
            : <button className="btn sm" onClick={() => setPdf({ state: "making", file: null, err: "" })} disabled={pdf.state === "making"}>{pdf.state === "making" ? "Making PDF…" : "Save as PDF"}</button>}
          <button className="btn ghost sm desk-only" onClick={() => window.print()}>Print</button>
          <button className="btn ghost sm" onClick={downloadCSV}>Spreadsheet</button>
        </div>
      </div>
      <p className="hint no-print" style={{ marginTop: -6 }}>{pdf.state === "ready" ? "Your PDF is ready. Tap Share PDF to save it to Files, send it, or print it." : "Save as PDF makes a file you can keep in Files, send to a doctor, or print."}</p>
      {pdf.err && <p className="warn no-print">{pdf.err}</p>}
      <ReportArticle c={c} />
      {pdf.state === "making" && <div className="pdf-stage" ref={stage} aria-hidden="true"><ReportArticle c={c} /></div>}
    </>
  );
}

// The report itself. Built to be read quickly: the answer first (summary and
// averages), then what changed and what was tested, then the detail.
function ReportArticle({ c }) {
  const weekly = c.daily.length > 120;
  const rows = weekly ? weeklyRows(c.daily, c.measures) : c.daily;
  const macro = c.findings.filter((f) => f.group === "macro"), micro = c.findings.filter((f) => f.group === "micro"), none = c.findings.filter((f) => f.group === "none");
  const LINES = { energy: { w: 2.25 }, inflammation: { w: 1.75, d: "5 3" }, clarity: { w: 1.75, d: "1 3" }, stress: { w: 1.75, d: "9 3 2 3" } };
  const core = c.measures.filter((m) => !m.own), own = c.measures.filter((m) => m.own);
  const styleOf = (m) => {
    if (m.own) { const l = ownLine(own.indexOf(m)); return { stroke: l.tone === "ink" ? "#161616" : "#777", strokeOpacity: l.opacity, strokeWidth: l.width, strokeDasharray: l.dash }; }
    return { stroke: m.key === "energy" || m.key === "clarity" ? "#161616" : "#777", strokeOpacity: m.key === "clarity" ? 0.6 : 1, strokeWidth: LINES[m.key].w, strokeDasharray: LINES[m.key].d };
  };
  const bm = c.version >= 2 && !!c.bowel;   // reports made before this stay as they were
  const chart = (ms) => <>
    <div className="r-chart">
      <ResponsiveContainer>
        <LineChart data={rows} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#E6E6E6" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d) => fmtDay(d, { month: "short", day: "numeric" })} stroke="#888" tickLine={false} axisLine={false} minTickGap={28} fontSize={10} />
          <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} stroke="#888" tickLine={false} axisLine={false} width={22} fontSize={10} />
          {ms.map((m) => <Line key={m.key} type="monotone" dataKey={m.key} {...styleOf(m)} dot={m.own && rows.length <= 62 ? { r: 1.5, strokeDasharray: "" } : false} connectNulls={weekly} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="r-legend">
      {ms.map((m) => <span key={m.key}><svg width="20" height="6" aria-hidden="true"><line x1="1" y1="3" x2="19" y2="3" {...styleOf(m)} /></svg>{m.label}</span>)}
    </div>
  </>;

  return (
      <article className="report">
        <header className="r-head">
          <div>
            <div className="r-brand"><img src="/logo.png" alt="" /> Pathways</div>
            <h1>{c.title || "Health report"}</h1>
            <p>{fmtDay(c.from)} – {fmtDay(c.to)} · {c.daysLogged} of {c.daysInRange} days logged</p>
            {c.diagnoses?.length > 0 && <p className="r-dx">Diagnoses: {c.diagnoses.join(", ")}</p>}
            {c.sensitivities?.length > 0 && <p className="r-dx">Food sensitivities (self-reported): {c.sensitivities.join(", ")}</p>}
          </div>
          <p className="r-meta">Created {fmtDay(localDate(c.generatedAt))}{c.email ? <><br />{c.email}</> : null}</p>
        </header>

        <section className="r-section">
          <h2>At a glance</h2>
          <p className="r-summary">{c.summary}</p>
          <div className="r-tiles">
            {c.measures.map((m) => {
              const d = m.prev != null ? Math.round((m.avg - m.prev) * 10) / 10 : null;
              const better = d != null && d !== 0 ? (m.higherBetter ? d > 0 : d < 0) : null;
              return (
                <div key={m.key} className="r-tile">
                  <span className="r-tile-label">{m.label}</span>
                  <span className="r-tile-avg">{m.avg}</span>
                  <span className="r-tile-sub">{d == null ? "no earlier data" : d === 0 ? "same as before" : `${d > 0 ? "▲" : "▼"} ${Math.abs(d)} vs before · ${better ? "better" : "worse"}`}</span>
                  <span className="r-tile-sub">range {m.min}–{m.max}{m.own ? ` · ${m.n} day${m.n === 1 ? "" : "s"} rated` : ""}</span>
                  {m.own && <span className="r-tile-sub">{m.higherBetter ? "higher" : "lower"} is better</span>}
                </div>
              );
            })}
          </div>
          <p className="r-note">Ratings are 1–10. Higher is better for energy and mental clarity; lower is better for inflammation and stress. "Before" is the same length of time just before this period.</p>
        </section>

        {rows.length > 1 && <section className="r-section">
          <h2>Over time{weekly ? " (weekly averages)" : ""}</h2>
          {chart(core)}
        </section>}

        {own.length > 0 && rows.length > 1 && <section className="r-section">
          <h2>Your own ratings over time{weekly ? " (weekly averages)" : ""}</h2>
          {chart(own)}
        </section>}

        <section className="r-section">
          <h2>What changed</h2>
          {c.timeline.length ? <ul className="r-timeline">{c.timeline.map((t, k) => <li key={k}><span>{fmtDay(t.date, { month: "short", day: "numeric" })}</span>{t.text}</li>)}</ul> : <p className="r-note">No changes to the routine in this period.</p>}
        </section>

        {c.doseChanges?.length > 0 && <section className="r-section">
          <h2>Dose changes</h2>
          <table className="r-table">
            <thead><tr><th>Date</th><th>Item</th><th>Change</th><th>Reason</th></tr></thead>
            <tbody>{c.doseChanges.map((d, k) => <tr key={k}><td>{fmtDay(d.date, { month: "short", day: "numeric" })}</td><td>{d.name}</td><td>{d.change}</td><td>{d.reason || <span className="r-muted">no reason given</span>}</td></tr>)}</tbody>
          </table>
        </section>}

        {c.offPlan?.length > 0 && <section className="r-section">
          <h2>Days a different amount was taken</h2>
          <table className="r-table">
            <thead><tr><th>Date</th><th>Item</th><th>Taken</th><th>Usual</th><th>Why</th></tr></thead>
            <tbody>{c.offPlan.map((d, k) => <tr key={k}><td>{fmtDay(d.date, { month: "short", day: "numeric" })}</td><td>{d.name}</td><td>{d.taken}</td><td>{d.usual}</td><td>{d.note || <span className="r-muted">—</span>}</td></tr>)}</tbody>
          </table>
          <p className="r-note">One-day amounts that differed from the usual dose at the time. The usual dose itself didn't change.</p>
        </section>}

        {c.tests.length > 0 && <section className="r-section">
          <h2>Tests</h2>
          {c.tests.map((t, k) => (
            <div key={k} className="r-test">
              <b>{t.name}</b> <span className="r-muted">{t.kind} · {fmtDay(t.from, { month: "short", day: "numeric" })} – {fmtDay(t.to, { month: "short", day: "numeric" })} · {t.status}</span>
              <p>{t.result || "Not enough logged days yet to compare against the weeks before it."}</p>
            </div>
          ))}
        </section>}

        <section className="r-section">
          <h2>What the data shows</h2>
          <p className="r-note">Comparisons of days with and without something, or before and after a change{c.findingsScope === "period" ? ", using days in this period (and the two weeks before it, as a baseline for changes early on)" : ""}. They show patterns in self-reported data, not causes or diagnoses.</p>
          {macro.length > 0 && <><h3>Clear patterns</h3>{macro.map((f, k) => <Finding key={k} f={f} />)}</>}
          {micro.length > 0 && <><h3>Smaller patterns to watch</h3>{micro.map((f, k) => <div key={k} className="r-finding"><b>{f.title}</b><p>{f.body}</p></div>)}</>}
          {none.length > 0 && <><h3>Checked, no clear difference</h3><p className="r-list">{none.map((f) => f.title).join(" · ")}</p></>}
          {!macro.length && !micro.length && !none.length && <p className="r-note">Not enough logged days yet for comparisons.</p>}
        </section>

        {c.routine.length > 0 && <section className="r-section">
          <h2>Routine during this period</h2>
          <table className="r-table">
            <thead><tr><th>Item</th><th>Amount</th><th>When</th><th>Since</th><th>Followed</th></tr></thead>
            <tbody>{c.routine.flatMap((g) => [
              <tr key={g.kind} className="r-group"><td colSpan={5}>{g.label}</td></tr>,
              ...g.items.map((i, k) => <tr key={g.kind + k}><td>{i.name}{i.status === "testing" ? " (testing)" : ""}{i.ended ? <span className="r-muted"> · ended {fmtDay(i.ended, { month: "short", day: "numeric" })}</span> : null}{i.product && <small className="r-sub">{i.product}</small>}{(i.avoid || []).map((x) => <small key={x} className="r-sub r-avoid">On the sensitivity list. {x}</small>)}</td><td>{i.amount || "—"}</td><td>{i.schedule}</td><td>{fmtDay(i.since, { month: "short", day: "numeric", year: "2-digit" })}</td><td>{i.adherence || "—"}</td></tr>),
            ])}</tbody>
          </table>
        </section>}

        {(c.foods.tolerated.length + c.foods.not.length + c.foods.testing.length + c.drinks.tolerated.length + c.drinks.not.length + c.drinks.testing.length) > 0 && <section className="r-section">
          <h2>Foods and drinks</h2>
          <table className="r-table">
            <tbody>
              {[["Foods", c.foods], ["Drinks", c.drinks]].map(([label, t]) => [
                t.not.length > 0 && <tr key={label + "n"}><td>{label} not tolerated</td><td>{t.not.join(", ")}</td></tr>,
                t.testing.length > 0 && <tr key={label + "t"}><td>{label} being tested</td><td>{t.testing.join(", ")}</td></tr>,
                t.tolerated.length > 0 && <tr key={label + "o"}><td>{label} tolerated</td><td>{t.tolerated.join(", ")}</td></tr>,
              ])}
            </tbody>
          </table>
        </section>}

        {c.intake && <Intake t={c.intake} />}

        {c.flares.length > 0 && <section className="r-section">
          <h2>Flare days</h2>
          <table className="r-table">
            <thead><tr><th>Date</th><th>Severity</th><th>Notes</th></tr></thead>
            <tbody>{c.flares.map((f) => <tr key={f.date}><td>{fmtDay(f.date, { month: "short", day: "numeric" })}</td><td>{f.severity ? `${f.severity} / 5` : "—"}</td><td>{f.notes || <span className="r-muted">no note</span>}</td></tr>)}</tbody>
          </table>
        </section>}

        {c.symptoms?.length > 0 && <section className="r-section">
          <h2>Symptoms</h2>
          <table className="r-table">
            <thead><tr><th>Symptom</th><th>Days</th><th>Linked by the person to</th></tr></thead>
            <tbody>{c.symptoms.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.days} of {c.daysInRange}</td><td>{s.links.length ? s.links.map(([n, k]) => `${n} (${k})`).join(", ") : <span className="r-muted">—</span>}</td></tr>)}</tbody>
          </table>
          <p className="r-note">Links are the person's own guesses at a cause, noted when the symptom happened. They are not findings from the data.</p>
        </section>}

        {c.bowel && <section className="r-section">
          <h2>Bowel movements</h2>
          <p style={{ margin: "0 0 6px" }}>{c.bowel.total} logged over {c.bowel.days} day{c.bowel.days === 1 ? "" : "s"} ({(c.bowel.total / c.bowel.days).toFixed(1)} a day){c.bowel.none ? `, including ${c.bowel.none} day${c.bowel.none === 1 ? "" : "s"} with none` : ""}.{c.bowel.healthy != null && c.bowel.total > 0 ? ` ${c.bowel.healthy} of ${c.bowel.total} (${Math.round((100 * c.bowel.healthy) / c.bowel.total)}%) were a healthy type.` : ""}</p>
          {c.bowel.total > 0 && <table className="r-table r-bowel">
            <thead><tr><th>Bristol type</th>{c.bowel.types.map((_, k) => <th key={k}>{k + 1}</th>)}</tr></thead>
            <tbody><tr><td>Times</td>{c.bowel.types.map((n, k) => <td key={k}>{n}</td>)}</tr>
              {c.bowel.rates && <tr><td>Rating</td>{c.bowel.rates.map((x, k) => <td key={k} className="r-muted">{x}</td>)}</tr>}</tbody>
          </table>}
          <p className="r-note">Bristol stool chart: 1–2 hard, 3–4 typical, 5–7 loose. {c.bowel.rates ? "Ratings are what each type usually means, not a diagnosis. " : ""}Days with nothing logged are left out.</p>
        </section>}

        {c.lifetime && <section className="r-section">
          <h2>All-time summary</h2>
          <p className="r-lifetime">Since {fmtDay(c.lifetime.since)}: {c.lifetime.days} day{c.lifetime.days === 1 ? "" : "s"} rated. Averages: {c.lifetime.averages.map((a) => `${a.label.toLowerCase()} ${a.avg}`).join(", ")}.{" "}
            {c.lifetime.clear.length ? <>Clear patterns across everything logged: {c.lifetime.clear.join("; ")}.</> : "No clear patterns across everything logged yet."}
            {c.lifetime.smaller ? ` ${c.lifetime.smaller} smaller one${c.lifetime.smaller === 1 ? "" : "s"} to watch.` : ""}</p>
        </section>}

        <footer className="r-foot">Self-reported in Pathways. Patterns over small numbers of days are observations, not diagnoses. Full daily detail is in the spreadsheet download.</footer>

        <section className="r-section r-appendix">
          <h2>Daily log</h2>
          <div className="r-wide"><table className="r-table r-daily">
            <thead><tr><th>Date</th>{core.map((m) => <th key={m.key}>{m.label === "Mental clarity" ? "Clarity" : m.label === "Inflammation" ? "Inflam." : m.label}</th>)}<th>Flare</th>{c.symptoms?.length > 0 && <th>Symptoms</th>}{bm && <th>Bowel type</th>}<th>Notes</th></tr></thead>
            <tbody>{c.daily.filter((d) => d.energy != null || (c.version >= 2 && (d.symptoms.length || d.bowel.length || d.notes))).map((d) => <tr key={d.date}>
              <td>{fmtDay(d.date, { month: "short", day: "numeric" })}</td>
              {core.map((m) => <td key={m.key}>{d[m.key] ?? "—"}</td>)}
              <td>{d.flare ? `${d.flare}/5` : ""}</td>{c.symptoms?.length > 0 && <td>{(d.symptoms || []).join(", ")}</td>}{bm && <td>{d.bowel === "none" ? "none" : d.bowel.map((x) => x.match(/\d/)[0]).join(", ")}</td>}<td>{d.notes}</td>
            </tr>)}</tbody>
          </table></div>
        </section>

        {own.length > 0 && <section className="r-section">
          <h2>Daily log: your own ratings</h2>
          <div className="r-wide"><table className="r-table">
            <thead><tr><th>Date</th>{own.map((m) => <th key={m.key}>{m.label}</th>)}</tr></thead>
            <tbody>{c.daily.filter((d) => own.some((m) => d[m.key] != null)).map((d) => <tr key={d.date}><td>{fmtDay(d.date, { month: "short", day: "numeric" })}</td>{own.map((m) => <td key={m.key}>{d[m.key] ?? "—"}</td>)}</tr>)}</tbody>
          </table></div>
        </section>}

      </article>
  );
}

// A clear pattern, with the numbers the app shows for it.
function Finding({ f }) {
  const v = f.view;
  if (!v) return <div className="r-finding"><b>{f.title}</b><p>{f.body}</p></div>;
  return (
    <div className="r-finding">
      <b>{f.title}</b> <span className="r-muted">{v.headline}</span>
      <div className="r-pair">{v.tables.map((t, k) => <InsightTable key={k} t={t} className="r-table r-ins" />)}</div>
      <p>{[v.lead, v.text, v.notes].filter(Boolean).join(" ")}</p>
    </div>
  );
}

// The average day's food, and what matched supplements add to it.
function Intake({ t }) {
  const main = t.rows.filter((r) => r.main && r.food), rest = t.rows.filter((r) => !r.main || (!r.food && r.supp)), supp = rest.some((r) => r.supp);
  const days = (n) => `${n} day${n === 1 ? "" : "s"}`;
  return (
    <section className="r-section">
      <h2>Average daily nutrition</h2>
      {main.length > 0 ? <div className="r-tiles">{main.map((r) => (
        <div key={r.key} className="r-tile">
          <span className="r-tile-label">{r.label}</span>
          <span className="r-tile-avg">{showAmount(r.food.avg, r.unit)}</span>
          <span className="r-tile-sub">range {showAmount(r.food.min)}–{showAmount(r.food.max, r.unit)}</span>
          <span className="r-tile-sub">over {days(r.food.days)}</span>
        </div>))}</div>
        : <p className="r-note">Not enough days with most of the food's nutrition logged to give an average for food. It takes at least {t.minDays}.</p>}
      {rest.length > 0 && <table className="r-table r-nut">
        <thead><tr><th>Nutrient</th><th>Food and drinks, a day</th><th>Days</th>{supp && <><th>Supplements, when taken</th><th>Days</th></>}</tr></thead>
        <tbody>{rest.map((r) => <tr key={r.key}><td>{r.label}</td><td>{r.food ? showAmount(r.food.avg, r.unit) : "—"}</td><td>{r.food ? r.food.days : ""}</td>{supp && <><td>{r.supp ? showAmount(r.supp.avg, r.unit) : "—"}</td><td>{r.supp ? r.supp.days : ""}</td></>}</tr>)}</tbody>
      </table>}
      <p className="r-note">Food averages only use days when most of the food logged lists that nutrient, so a half-logged day doesn't read as eating little. "—" means not enough was listed, not zero. Numbers come from product labels and public food databases.
        {t.counted.length > 0 && ` Supplement amounts are from the labels of ${t.counted.join(", ")}${t.uncounted ? `; ${t.uncounted} other${t.uncounted === 1 ? " isn't" : "s aren't"} matched to a label, so not counted` : ""}.`}</p>
    </section>
  );
}

function weeklyRows(daily, measures) {
  const weeks = {};
  daily.forEach((d) => { const dt = new Date(d.date + "T12:00:00"); const mon = addDays(d.date, -((dt.getDay() + 6) % 7)); (weeks[mon] ||= []).push(d); });
  const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  return Object.keys(weeks).sort().map((w) => ({ date: w, ...Object.fromEntries(measures.map((m) => [m.key, mean(weeks[w].map((d) => d[m.key]))])) }));
}
