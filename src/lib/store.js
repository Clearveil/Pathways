// ---------------------------------------------------------------------------
// Storage boundary, Supabase edition.
//
// Same three functions as the localStorage version, same signatures:
//   load()          -> the whole data object for the signed-in user
//   saveAll(data)   -> persist the whole data object
//   pref(key, val)  -> device-local preferences (theme), still localStorage
//
// The app still thinks in one big object { entries, foods, interventions,
// meals, workouts, measures }. This file translates each collection to and from a
// normalized table, and on save only sends rows that actually changed since
// the last sync, plus deletes for rows that disappeared. That keeps every
// click cheap and every data point a real row you can query.
// ---------------------------------------------------------------------------
import { supabase, LOCAL_ONLY } from "./supabase.js";
import { localStore } from "./store.local.js";
import { clearDevice } from "./unsynced.js";
import { KEY, EMPTY, migrate } from "./utils.js";
import { doseLabel } from "./dose.js";

// The app uses "" for "nothing here"; Postgres wants null. Convert at the edge.
const nul = (v) => (v === "" || v === undefined ? null : v);
const str = (v) => (v == null ? "" : v);
const stamp = (v) => (v ? new Date(v).toISOString() : new Date().toISOString());

// One entry per collection: which table it lives in, and how to map a row
// each way. Column names are snake_case in the database, camelCase in the app.
const TABLES = {
  entries: {
    table: "entries", order: "date",
    toRow: (e) => ({
      id: e.id, date: e.date,
      energy: e.energy ?? null, inflammation: e.inflammation ?? null, clarity: e.clarity ?? null, stress: e.stress ?? null,
      flare: !!e.flare, severity: e.severity ?? null,
      activity: nul(e.activity), activity_auto: !!e.activityAuto, activity_note: nul(e.activityNote), notes: nul(e.notes),
      taken: e.taken || [], doses: e.doses || {}, custom: e.custom || {}, dose_notes: e.doseNotes || {}, meals_done: e.meals || [], wo_status: e.woStatus || {},
      extras: e.extras || [], extra_workouts: e.extraWorkouts || [], drinks: e.drinks || [], activity_status: e.activityStatus || {}, routine_extras: e.routineExtras || [],
      symptoms: e.symptoms || [], bowel: e.bowel || [], bowel_none: !!e.bowelNone,
      updated_at: stamp(e.updatedAt),
    }),
    fromRow: (r) => ({
      id: r.id, date: r.date,
      energy: r.energy, inflammation: r.inflammation, clarity: r.clarity, stress: r.stress, flare: r.flare, severity: r.severity,
      activity: str(r.activity), activityAuto: !!r.activity_auto, activityNote: str(r.activity_note), notes: str(r.notes),
      taken: r.taken || [], doses: r.doses || {}, custom: r.custom || {}, doseNotes: r.dose_notes || {}, meals: r.meals_done || [], woStatus: r.wo_status || {},
      extras: r.extras || [], extraWorkouts: r.extra_workouts || [], drinks: r.drinks || [], activityStatus: r.activity_status || {}, routineExtras: r.routine_extras || [],
      symptoms: r.symptoms || [], bowel: r.bowel || [], bowelNone: !!r.bowel_none,
      updatedAt: stamp(r.updated_at),
    }),
  },
  foods: {
    table: "foods", order: "name",
    toRow: (f) => ({ id: f.id, name: f.name, kind: f.kind === "drink" ? "drink" : "food", size: nul(f.size), archived_at: f.archivedAt || null, category: nul(f.category), status: f.status, confidence: f.confidence, last_tested: nul(f.lastTested), product_id: nul(f.productId), updated_at: stamp(f.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, kind: r.kind || "food", size: str(r.size), archivedAt: r.archived_at || "", category: str(r.category), status: r.status, confidence: r.confidence, lastTested: str(r.last_tested), productId: str(r.product_id), updatedAt: stamp(r.updated_at) }),
  },
  interventions: {
    table: "interventions", order: "start_date",
    toRow: (i) => ({ id: i.id, name: i.name, type: i.type, dose: nul(doseLabel(i)), dose_amount: i.doseAmount ?? null, dose_unit: nul(i.doseUnit), dose_note: nul(i.doseNote), source: nul(i.source), start_date: nul(i.start), end_date: nul(i.end), status: i.status, outcome: nul(i.outcome), intensity: nul(i.intensity), archived_at: i.archivedAt || null, doses_per_day: i.dosesPerDay || 1, days: i.days?.length && i.days.length < 7 ? i.days : null, times: (i.times || []).filter(Boolean).length ? i.times.filter(Boolean) : null, matches: i.matches || [], updated_at: stamp(i.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, type: r.type, dose: str(r.dose), doseAmount: r.dose_amount == null ? null : Number(r.dose_amount), doseUnit: str(r.dose_unit), doseNote: str(r.dose_note), source: str(r.source), start: str(r.start_date), end: str(r.end_date), status: r.status, outcome: str(r.outcome), intensity: str(r.intensity), archivedAt: r.archived_at || "", dosesPerDay: r.doses_per_day || 1, days: r.days?.length ? r.days : null, times: r.times || [], matches: r.matches || [], updatedAt: stamp(r.updated_at) }),
  },
  meals: {
    table: "meal_plan", order: "date",
    toRow: (m) => ({ id: m.id, date: m.date, meal: m.meal, items: nul(m.items), plan_key: m.planKey || `${m.meal}|${m.items}`, updated_at: stamp(m.updatedAt) }),
    fromRow: (r) => ({ id: r.id, date: r.date, meal: r.meal, items: str(r.items), planKey: r.plan_key, updatedAt: stamp(r.updated_at) }),
  },
  workouts: {
    table: "workout_plan", order: "date",
    toRow: (w) => ({ id: w.id, date: w.date, workout: w.workout, details: nul(w.details), plan_key: w.planKey || `${w.workout}|${w.details}`, updated_at: stamp(w.updatedAt) }),
    fromRow: (r) => ({ id: r.id, date: r.date, workout: r.workout, details: str(r.details), planKey: r.plan_key, updatedAt: stamp(r.updated_at) }),
  },
  // The symptom list. Like measures, after the day's entry on purpose.
  symptoms: {
    table: "symptoms", order: "created_at",
    toRow: (s) => ({ id: s.id, name: s.name, archived_at: s.archivedAt || null, created_at: stamp(s.createdAt), updated_at: stamp(s.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, archivedAt: r.archived_at || "", createdAt: stamp(r.created_at), updatedAt: stamp(r.updated_at) }),
  },
  // Last on purpose: if the database refuses one (more than 10 in use), the
  // day's entry has already been saved.
  measures: {
    table: "measures", order: "created_at",
    toRow: (m) => ({ id: m.id, name: m.name, higher_better: !!m.higherBetter, archived_at: m.archivedAt || null, created_at: stamp(m.createdAt), updated_at: stamp(m.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, higherBetter: r.higher_better, archivedAt: r.archived_at || "", createdAt: stamp(r.created_at), updatedAt: stamp(r.updated_at) }),
  },
  // Foods scanned, looked up or typed in (Detailed food tracking).
  products: {
    table: "products", order: "created_at",
    toRow: (p) => ({ id: p.id, name: p.name, brand: nul(p.brand), codes: p.codes || [], serving: nul(p.serving), serving_grams: p.servingGrams ?? null, per: p.per, nutrients: p.nutrients || {}, ingredients: nul(p.ingredients), allergens: p.allergens || [], source: nul(p.source), source_link: nul(p.sourceLink), kind: p.kind === "supplement" ? "supplement" : "food", contents: p.contents || [], archived_at: p.archivedAt || null, created_at: stamp(p.createdAt), updated_at: stamp(p.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, brand: str(r.brand), codes: r.codes || [], serving: str(r.serving), servingGrams: r.serving_grams == null ? null : Number(r.serving_grams), per: r.per, nutrients: r.nutrients || {}, ingredients: str(r.ingredients), allergens: r.allergens || [], source: str(r.source), sourceLink: str(r.source_link), kind: r.kind || "food", contents: r.contents || [], archivedAt: r.archived_at || "", createdAt: stamp(r.created_at), updatedAt: stamp(r.updated_at) }),
  },
  // What the person avoids, checked against anything scanned.
  sensitivities: {
    table: "sensitivities", order: "created_at",
    toRow: (s) => ({ id: s.id, name: s.name, archived_at: s.archivedAt || null, created_at: stamp(s.createdAt), updated_at: stamp(s.updatedAt) }),
    fromRow: (r) => ({ id: r.id, name: r.name, archivedAt: r.archived_at || "", createdAt: stamp(r.created_at), updatedAt: stamp(r.updated_at) }),
  },
};

// A stable fingerprint of a row, so "did this change?" is a string compare.
// Keys are sorted at every level so object key order can't produce a false diff.
const sig = (v) => JSON.stringify(v, (_k, x) =>
  x && typeof x === "object" && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, k) => { o[k] = x[k]; return o; }, {})
    : x);

// What the database held after the last successful load or save:
// collection -> Map(id -> fingerprint). saveAll diffs against this.
let last = {};
// Saves run one at a time, in order, so two quick clicks can't race each other.
let queue = Promise.resolve();

// `owner` is whose data this is. If someone else has signed in since, stop:
// one person's entries must never be saved into another's account.
async function requireUser(owner) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("not signed in");
  if (owner && data.session.user.id !== owner) throw new Error("a different account is signed in");
  return data.session.user.id;
}

async function sync(data, owner) {
  const userId = await requireUser(owner);
  const synced = last; // this account's record, even if another one loads meanwhile
  for (const key of Object.keys(TABLES)) {
    const { table, toRow } = TABLES[key];
    const rows = data[key] || [];
    if (rows.some((r) => !r.id)) throw new Error(`${key}: a row has no id`);
    const prev = synced[key] || new Map();
    const next = new Map(rows.map((r) => [r.id, sig(r)]));
    const gone = [...prev.keys()].filter((id) => !next.has(id));
    const changed = rows.filter((r) => prev.get(r.id) !== next.get(r.id));

    // Every query filters by user_id. RLS is the safety net, not the plan.
    if (gone.length) {
      const { error } = await supabase.from(table).delete().eq("user_id", userId).in("id", gone);
      if (error) throw new Error(error.message);
    }
    if (changed.length) {
      const opts = table === "entries" ? { onConflict: "user_id,date" } : undefined;
      const { error } = await supabase.from(table).upsert(changed.map((r) => ({ user_id: userId, ...toRow(r) })), opts);
      if (error) throw new Error(error.message);
    }
    synced[key] = next;
  }
  return true;
}

const supabaseStore = {
  async load() {
    const userId = await requireUser();
    const keys = Object.keys(TABLES);
    const results = await Promise.all(keys.map((k) =>
      supabase.from(TABLES[k].table).select("*").eq("user_id", userId).order(TABLES[k].order)));
    const out = { ...EMPTY };
    keys.forEach((k, i) => {
      const { data: rows, error } = results[i];
      if (error) throw new Error(`${TABLES[k].table}: ${error.message}`);
      out[k] = rows.map(TABLES[k].fromRow);
    });
    const d = migrate(out);
    d.changes = await this.loadChanges().catch(() => []);
    d.doseChanges = await this.loadDoseChanges().catch(() => []);
    last = {};
    keys.forEach((k) => { last[k] = new Map(d[k].map((r) => [r.id, sig(r)])); });
    return d;
  },

  saveAll(data, owner) {
    const run = queue.then(() => sync(data, owner));
    queue = run.catch(() => {}); // a failed save must not block the next one
    return run;
  },

  // Resolves once every save already under way has finished or failed.
  settled() { return queue; },
  // Proves to our own server helper (api/) that someone is signed in.
  async token() { return (await supabase.auth.getSession()).data.session?.access_token || ""; },

  // Append-only history of Index changes and removed days, written by the
  // database. Oldest first.
  async loadChanges() {
    const userId = await requireUser();
    const { data, error } = await supabase.from("change_log").select("at, tbl, row_id, name, action, field, old_value, new_value").eq("user_id", userId).order("at", { ascending: true }).limit(10000);
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({ at: r.at, tbl: r.tbl, rowId: r.row_id, name: r.name, action: r.action, field: r.field, oldValue: r.old_value, newValue: r.new_value }));
  },

  // Dose changes with their reasons. Append-only: the database accepts new
  // rows and refuses edits and deletes, so this history can't be rewritten.
  async loadDoseChanges() {
    const userId = await requireUser();
    const { data, error } = await supabase.from("dose_changes").select("id, intervention_id, name, effective_date, from_amount, from_unit, to_amount, to_unit, reason, created_at").eq("user_id", userId).order("effective_date", { ascending: true }).order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    const num = (v) => (v == null ? null : Number(v));
    return (data || []).map((r) => ({ id: r.id, interventionId: r.intervention_id, name: r.name, date: r.effective_date, fromAmount: num(r.from_amount), fromUnit: str(r.from_unit), toAmount: num(r.to_amount), toUnit: str(r.to_unit), reason: str(r.reason), createdAt: r.created_at }));
  },
  async addDoseChange(r, owner) {
    const userId = await requireUser(owner);
    const { error } = await supabase.from("dose_changes").insert({ user_id: userId, id: r.id, intervention_id: r.interventionId, name: r.name, effective_date: r.date, from_amount: r.fromAmount ?? null, from_unit: nul(r.fromUnit), to_amount: r.toAmount ?? null, to_unit: nul(r.toUnit), reason: nul(r.reason), created_at: r.createdAt });
    // Already saved (a retry after a dropped connection): nothing to do.
    if (error && error.code !== "23505") throw new Error(error.message);
    return true;
  },

  // Exported reports: kept permanently, with their full content.
  async listReports() {
    const userId = await requireUser();
    const { data, error } = await supabase.from("reports").select("id, created_at, range_from, range_to, title, content").eq("user_id", userId).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({ id: r.id, createdAt: r.created_at, from: r.range_from, to: r.range_to, title: r.title, content: r.content }));
  },
  async saveReport(r) {
    const userId = await requireUser();
    const { error } = await supabase.from("reports").insert({ user_id: userId, id: r.id, range_from: r.from, range_to: r.to, title: r.title, content: r.content });
    if (error) throw new Error(error.message);
    return true;
  },

  // The signed-in person's profile row: plan and the like.
  async profile() {
    const userId = await requireUser();
    const { data } = await supabase.from("profiles").select("plan, phone, marketing_texts, diagnoses, food_mode, show_calories").eq("id", userId).maybeSingle();
    return data || { plan: "free" };
  },

  // Only phone, texting consent, diagnoses and the food mode can be changed
  // from the browser; the database refuses anything else on profiles.
  async updateProfile(patch) {
    const userId = await requireUser();
    const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
    if (error) throw new Error(error.message);
    return true;
  },

  // Erases the account and everything in it, for good. The password is
  // checked first, so an unlocked phone isn't enough to do it.
  async deleteAccount(password) {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) throw new Error("You're not signed in. Sign in again, then try once more.");
    const { error: bad } = await supabase.auth.signInWithPassword({ email: s.session.user.email, password });
    if (bad) throw new Error(bad.code === "invalid_credentials" ? "That password isn't right." : bad.message);
    await queue; // let a save that's already on its way finish
    const { error, status } = await supabase.rpc("delete_my_account");
    // No answer at all: it may or may not have gone through, so say so.
    if (error && !status) throw Object.assign(new Error("The connection dropped, so we can't tell if your account was deleted. Reconnect and try again. If your password no longer works, it's gone."), { unsure: true });
    if (error) throw new Error(error.message);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    clearDevice(s.session.user.id);
    return true;
  },

  // Theme and the like belong to the device, not the account.
  async pref(k, v) {
    if (v === undefined) return localStorage.getItem(`${KEY}:${k}`);
    localStorage.setItem(`${KEY}:${k}`, v);
    return v;
  },
};

// The boundary the rest of the app imports. One line decides which backend.
export const store = LOCAL_ONLY ? localStore : supabaseStore;
