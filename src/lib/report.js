// Builds a report as plain data. That data is what gets saved, so a report
// reopened months later shows exactly what was exported, even if the
// underlying log has changed since.

import { addDays, today, logged, scheduleLabel, isActivity, usesStatus, scheduledOn, changesOf, testWindows, testStart, localDate, KIND_LABEL, INT_TYPE, doseHistory, doseStepText, offPlanDoses } from "./utils.js";
import { doseLabel, fmtAmt, unitFor } from "./dose.js";
import { buildInsights } from "./insights.js";
import { CORE_MEASURES, allOwnMeasures, ratingOf } from "./measures.js";
import { NUTRIENTS, dayNutrition, fullName, productById } from "./nutrition.js";
import { MIN_AVG, averageDay } from "./nutrients.js";
import { daySupplements, matchOn, servingsTaken } from "./supplements.js";
import { checkProduct, foundText } from "./sensitivities.js";
import { BRISTOL } from "./symptoms.js";

export const REPORT_MEASURES = CORE_MEASURES;
const dayDiff = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null; };
export const fmtDay = (ds, opts = { month: "short", day: "numeric", year: "numeric" }) => new Date(ds + "T12:00:00").toLocaleDateString("en-US", opts);

const FIELD_TEXT = { status: "status", days: "days", times: "times", doses_per_day: "how it's taken", start_date: "start date", end_date: "end date", intensity: "intensity", dose_unit: "dose unit", name: "name", category: "category", confidence: "confidence", kind: "section", size: "usual size", type: "section", dose_note: "note" };

export function buildReport(data, { from, to, title, email, diagnoses, sensitivities, nutrition }) {
  const len = dayDiff(from, to) + 1;
  const prevTo = addDays(from, -1), prevFrom = addDays(from, -len);
  const inRange = data.entries.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const E = inRange.filter(logged);
  const P = data.entries.filter((e) => logged(e) && e.date >= prevFrom && e.date <= prevTo);
  const byId = Object.fromEntries(data.interventions.map((i) => [i.id, i]));

  // ---- at a glance
  // Their own ratings are included if any were given in the period, even for
  // something they've since stopped tracking.
  const rated = [...REPORT_MEASURES, ...allOwnMeasures(data)];
  const measures = rated.map((m) => {
    const vals = E.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
    return { ...m, avg: mean(vals), prev: mean(P.map((e) => ratingOf(e, m.key))), min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null, n: vals.length };
  }).filter((m) => m.n > 0);
  const flareDays = E.filter((e) => e.flare);
  const prevFlareRate = P.length ? P.filter((e) => e.flare).length / P.length : null;

  // ---- doses: every change in the period with its reason, and days
  // something was taken at a different amount than usual
  const amt = (n, u) => `${fmtAmt(n)}${u ? " " + unitFor(n, u) : ""}`;
  const doseChanges = doseHistory(data).filter((h) => h.date >= from && h.date <= to)
    .map((h) => ({ date: h.date, name: h.name, change: doseStepText(h), reason: h.reason }));
  const offPlan = inRange.flatMap((e) => offPlanDoses(data, e))
    .map((x) => ({ date: x.date, name: x.name, taken: amt(x.taken, x.unit), usual: amt(x.usual, x.unit), more: x.more, note: x.note }));
  const offPlanText = (date) => offPlan.filter((x) => x.date === date).map((x) => `${x.name} ${x.taken} (usual ${x.usual})${x.note ? `: ${x.note}` : ""}`);

  // ---- daily rows: chart, appendix and CSV
  const names = (ids) => (ids || []).map((id) => byId[id]?.name).filter(Boolean);
  const daysRated = [...REPORT_MEASURES, ...allOwnMeasures(data).filter((m) => inRange.some((e) => ratingOf(e, m.key) != null))];
  // Only in Detailed food tracking, and calories only if they're shown.
  const cals = !!nutrition?.calories;
  const eaten = (e) => {
    if (!nutrition) return {};
    const d = dayNutrition(e), s = daySupplements(data, e, cals).totals;
    const pick = (t) => Object.fromEntries(NUTRIENTS.filter((n) => t[n.key] && (cals || n.key !== "calories")).map((n) => [n.key, Math.round(t[n.key].value * 100) / 100]));
    return { nut: pick(d.totals), nutOf: d.logged ? [d.known, d.logged] : null, supp: pick(s) };
  };
  const daily = inRange.map((e) => ({
    date: e.date, ...Object.fromEntries(daysRated.map((m) => [m.key, ratingOf(e, m.key)])),
    flare: e.flare ? (e.severity || 1) : null, activity: e.activity || "", notes: (e.notes || "").trim(),
    taken: names(e.taken).map((n) => { const id = data.interventions.find((i) => i.name === n)?.id; const d = (e.doses || {})[id]; return d != null ? `${n} (${d}${byId[id]?.doseUnit ? " " + byId[id].doseUnit : ""})` : n; }),
    done: Object.entries(e.activityStatus || {}).filter(([, s]) => s === "done" || s === "modified").map(([id]) => byId[id]?.name).filter(Boolean),
    skipped: Object.entries(e.activityStatus || {}).filter(([, s]) => s === "skipped").map(([id]) => byId[id]?.name).filter(Boolean),
    food: (e.extras || []).map((x) => `${x.items}${(x.qty || 1) > 1 ? ` ×${x.qty}` : ""}`),
    drinks: (e.drinks || []).map((x) => `${x.name}${x.size ? ` ${x.size}` : ""}${(x.qty || 1) > 1 ? ` ×${x.qty}` : ""}`),
    oneOffs: [...(e.extraWorkouts || []).map((x) => x.workout), ...(e.routineExtras || []).map((x) => x.name)],
    differentDoses: offPlanText(e.date),
    symptoms: (e.symptoms || []).map((x) => x.name),
    bowel: e.bowelNone ? "none" : (e.bowel || []).map((b) => `type ${b.type}${b.time ? ` at ${b.time}` : ""}`),
    ...eaten(e),
  }));

  // ---- symptoms in the period: how many days each, and what the person
  // linked them to (their own guesses, labelled as such in the report)
  const symBy = {};
  inRange.forEach((e) => (e.symptoms || []).forEach((x) => {
    const k = x.name.trim().toLowerCase(); if (!k) return;
    const s = (symBy[k] ||= { name: x.name.trim(), days: 0, links: {} });
    s.days += 1;
    (x.triggers || []).forEach((t) => { const lk = `${t.name}${t.day === -1 ? " the day before" : ""}`; s.links[lk] = (s.links[lk] || 0) + 1; });
  }));
  const symptoms = Object.values(symBy).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name))
    .map((s) => ({ name: s.name, days: s.days, links: Object.entries(s.links).sort((a, b) => b[1] - a[1]).slice(0, 6) }));

  // ---- bowel movements in the period
  const bDays = inRange.filter((e) => (e.bowel || []).length || e.bowelNone);
  const bAll = bDays.flatMap((e) => e.bowel || []);
  const bowel = bDays.length ? {
    days: bDays.length, total: bAll.length, none: bDays.filter((e) => !(e.bowel || []).length).length,
    types: [1, 2, 3, 4, 5, 6, 7].map((t) => bAll.filter((b) => b.type === t).length),
    rates: BRISTOL.map((b) => b.rate), healthy: bAll.filter((b) => b.type === 3 || b.type === 4).length,
  } : null;

  // ---- what changed: starts, stops, dose changes, plus status/schedule edits from the log
  const timeline = [];
  const seen = new Set();
  const push = (date, text) => { const k = date + "|" + text; if (!seen.has(k) && date >= from && date <= to) { seen.add(k); timeline.push({ date, text }); } };
  changesOf(data).forEach((ch) => ch.items.forEach((x) => push(ch.date, `${x.verb} ${x.name}${x.verb === "Started" && x.kind ? ` (${x.kind})` : ""}`)));
  (data.changes || []).forEach((c) => {
    const d = localDate(c.at);
    if (c.tbl === "entries" && c.action === "removed") return push(d, `Removed the log for ${fmtDay(c.name, { month: "short", day: "numeric" })}`);
    // Editing the symptom or sensitivity list isn't a change to the routine; days show what was had.
    if (c.tbl === "symptoms" || c.tbl === "sensitivities") return;
    if (c.tbl === "measures") {
      if (c.action === "added" || (c.field === "archived_at" && !c.newValue)) return push(d, `Started tracking ${c.name}`);
      if (c.field === "archived_at") return push(d, `Stopped tracking ${c.name}`);
      if (c.field === "name") return push(d, `Renamed ${c.oldValue} to ${c.newValue} (something you rate)`);
      if (c.field === "higher_better") return push(d, `${c.name}: now ${c.newValue ? "higher" : "lower"} is better`);
      return;
    }
    if (c.action === "changed" && c.field === "archived_at" && c.newValue) return push(d, `Removed ${c.name} from the Index`);
    if (c.action !== "changed" || ["dose_amount", "start_date", "end_date", "archived_at"].includes(c.field)) return;
    if (c.tbl === "foods" && c.field === "status") return push(d, `${c.name}: ${c.oldValue || "—"} → ${c.newValue}`);
    if (c.tbl === "interventions" && c.field === "status") return push(d, `${c.name}: ${c.oldValue} → ${c.newValue}`);
    if (c.tbl === "interventions" && ["days", "times", "doses_per_day", "intensity"].includes(c.field)) return push(d, `${c.name}: ${FIELD_TEXT[c.field]} changed`);
  });
  timeline.sort((a, b) => a.date.localeCompare(b.date));

  // ---- findings: from this period, plus the two weeks before it so a
  // change early in the period still has a baseline to compare against.
  // "Now" is the report's end date, so an old period reads as it was then.
  const lead = addDays(from, -14);
  const cards = buildInsights({ ...data, entries: data.entries.filter((e) => e.date >= lead && e.date <= to) }, { asOf: to, nutrition });
  const findings = cards.filter((c) => ["macro", "micro", "none"].includes(c.group)).map((c) => ({
    group: c.group, title: c.title, body: c.body,
    // The clear ones keep the same table the app shows.
    ...(c.group === "macro" && c.view?.tables?.length ? { view: { headline: c.view.headline, lead: c.view.lead || "", text: c.view.text || "", notes: c.view.notes || "", tables: c.view.tables } } : {}),
  }));
  // Everything up to the end date: test results (a test can start before
  // the period) and a short all-time summary at the end of the report.
  const allCards = buildInsights({ ...data, entries: data.entries.filter((e) => e.date <= to) }, { asOf: to, nutrition });
  const everE = data.entries.filter((e) => e.date <= to && e.energy != null);
  const lifetime = everE.length ? {
    since: everE[0].date, days: everE.length,
    averages: REPORT_MEASURES.map((m) => { const v = everE.map((e) => e[m.key]).filter((x) => x != null); return v.length ? { label: m.label, avg: Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 } : null; }).filter(Boolean),
    clear: allCards.filter((c) => c.group === "macro").slice(0, 8).map((c) => c.title),
    smaller: allCards.filter((c) => c.group === "micro").length,
  } : null;

  // ---- tests that overlap the period, with their result card if there is one
  const tests = [];
  data.interventions.filter((i) => ["testing", "established", "discontinued"].includes(i.status) && i.start).forEach((i) => {
    const s = testStart(data, i), e = i.end || today();
    if (s <= to && e >= from) tests.push({ name: i.name, kind: isActivity(i) ? "activity" : i.type, from: s, to: e, status: i.status, result: allCards.find((c) => c.title.startsWith(i.name + " ("))?.body || null });
  });
  testWindows(data).forEach((w) => { if (w.from <= to && w.to >= from) tests.push({ name: w.name, kind: w.kind, from: w.from, to: w.to, status: w.result, result: allCards.find((c) => c.title.startsWith(w.name + " ("))?.body || null }); });

  // ---- routine during the period, with how often it was taken / done
  // A supplement matched to its product also says which one, and if its label
  // lists something on the person's sensitivity list (when that's included).
  const productFor = (i) => {
    const p = nutrition && i.type === "supplement" ? productById(data, matchOn(i, to)?.productId) : null;
    if (!p) return {};
    const name = fullName(p);
    return { product: name.toLowerCase() === i.name.toLowerCase() ? "" : name, avoid: sensitivities?.length ? checkProduct(data, p).hits.filter((h) => !h.food).map((h) => `${h.name}: ${foundText(h)}`) : [] };
  };
  const routine = INT_TYPE.map((kind) => {
    const items = data.interventions.filter((i) => (isActivity(i) ? "activity" : i.type) === kind && i.start && i.start <= to && (!i.end || i.end >= from)).map((i) => {
      const days = E.filter((e) => e.date >= i.start && (!i.end || e.date <= i.end) && scheduledOn(i, e.date));
      let adherence = null;
      if (days.length) {
        if (usesStatus(i)) {
          const done = days.filter((e) => ["done", "modified"].includes((e.activityStatus || {})[i.id])).length, skipped = days.filter((e) => (e.activityStatus || {})[i.id] === "skipped").length;
          adherence = `done ${done}, skipped ${skipped} of ${days.length} logged days`;
        } else {
          const t = days.filter((e) => e.taken?.includes(i.id)).length;
          adherence = `taken ${t} of ${days.length} logged days (${Math.round((100 * t) / days.length)}%)`;
        }
      }
      return { name: i.name, amount: isActivity(i) ? [i.doseNote, i.intensity].filter(Boolean).join(" · ") : doseLabel(i), schedule: scheduleLabel(i), since: i.start, ended: i.end || "", status: i.status, removed: !!i.archivedAt, adherence, ...productFor(i) };
    });
    return { kind, label: KIND_LABEL[kind], items };
  }).filter((g) => g.items.length);

  // ---- foods and drinks by tolerance
  const tol = (kind) => {
    const list = data.foods.filter((f) => (f.kind || "food") === kind && !f.archivedAt);
    return { tolerated: list.filter((f) => f.status === "tolerated").map((f) => f.name), not: list.filter((f) => f.status === "not tolerated").map((f) => f.name), testing: list.filter((f) => f.status === "testing").map((f) => f.name), unknown: list.filter((f) => f.status === "unknown").length };
  };

  // ---- the average day's nutrition: food and drinks per day, and what
  // matched supplements add on the days they were taken
  const averages = () => {
    const food = averageDay(inRange, { calories: cals }), supp = {}, seenIds = new Set(), countedIds = new Set();
    inRange.forEach((e) => {
      Object.entries(daySupplements(data, e, cals).totals).forEach(([k, t]) => (supp[k] ||= []).push(t.value));
      (e.taken || []).forEach((id) => { const i = byId[id]; if (i?.type !== "supplement") return; seenIds.add(id); if (servingsTaken(data, i, e) > 0 && productById(data, matchOn(i, e.date)?.productId)?.contents?.length) countedIds.add(id); });
    });
    const rows = NUTRIENTS.map((n) => {
      const f = food.find((x) => x.key === n.key), s = supp[n.key];
      return f || s ? { key: n.key, label: n.label, unit: n.unit, main: !!n.main, food: f ? { avg: f.avg, min: f.min, max: f.max, days: f.days } : null, supp: s ? { avg: s.reduce((a, x) => a + x, 0) / s.length, days: s.length } : null } : null;
    }).filter(Boolean);
    const foodDays = inRange.filter((e) => dayNutrition(e).known > 0).length;
    if (!rows.length && !foodDays) return null;
    return { rows, foodDays, minDays: MIN_AVG, counted: [...countedIds].map((id) => byId[id].name), uncounted: seenIds.size - countedIds.size };
  };
  const intake = nutrition ? averages() : null;

  // ---- one plain-language summary sentence
  const en = measures.find((m) => m.key === "energy");
  const bits = [];
  if (en) bits.push(`Energy averaged ${en.avg}${en.prev != null ? ` (${en.avg - en.prev >= 0.05 ? "up" : en.avg - en.prev <= -0.05 ? "down" : "level"} from ${en.prev} the period before)` : ""}`);
  bits.push(`${flareDays.length} flare day${flareDays.length === 1 ? "" : "s"} (${E.length ? Math.round((100 * flareDays.length) / E.length) : 0}% of logged days${prevFlareRate != null ? `, vs ${Math.round(prevFlareRate * 100)}% before` : ""})`);
  if (tests.length) bits.push(`${tests.length} test${tests.length === 1 ? "" : "s"} in this period`);
  if (timeline.length) bits.push(`${timeline.length} change${timeline.length === 1 ? "" : "s"} to the routine`);
  if (doseChanges.length) bits.push(`${doseChanges.length} dose change${doseChanges.length === 1 ? "" : "s"}`);
  if (symptoms.length) bits.push(`${symptoms.length} different symptom${symptoms.length === 1 ? "" : "s"} logged`);
  if (bowel?.total) bits.push(`${(bowel.total / bowel.days).toFixed(1)} bowel movements a day, ${Math.round((100 * bowel.healthy) / bowel.total)}% of them a healthy type`);
  if (offPlan.length) bits.push(`${offPlan.length} time${offPlan.length === 1 ? "" : "s"} a different amount than usual was taken`);

  return {
    version: 2, title: title || "", from, to, generatedAt: new Date().toISOString(), email: email || "",
    daysInRange: len, daysLogged: E.length, summary: bits.join(". ") + ".",
    measures, ownColumns: daysRated.filter((m) => m.own).map((m) => ({ key: m.key, label: m.label })), flares: flareDays.map((e) => ({ date: e.date, severity: e.severity || null, notes: (e.notes || "").trim() })),
    daily, timeline, tests, findings, routine, foods: tol("food"), drinks: tol("drink"),
    doseChanges, offPlan, symptoms, bowel, intake, lifetime, findingsScope: "period",
    diagnoses: (diagnoses || []).filter(Boolean),
    sensitivities: (sensitivities || []).filter(Boolean),
  };
}

// Spreadsheet version: one row per day, every field.
export function reportCSV(c) {
  // Reports saved before symptoms existed keep exporting exactly as they did.
  const sb = c.daily.some((d) => d.symptoms !== undefined);
  // Nutrition columns only for what was actually logged in the period.
  const cols = (field, end) => NUTRIENTS.filter((n) => c.daily.some((d) => d[field]?.[n.key] != null)).map((n) => ({ field, key: n.key, head: `${n.label.toLowerCase().replace(/ /g, "_")}${n.unit ? `_${n.unit === "µg" ? "mcg" : n.unit}` : ""}${end}` }));
  const nu = [...cols("nut", ""), ...cols("supp", "_from_supplements")], some = nu.some((x) => x.field === "nut");
  const q = (v) => { const s = Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["date", "energy", "inflammation", "mental_clarity", "stress", "flare_severity", "activity_level", "taken", "different_from_usual_dose", "dose_changes", "activities_done", "activities_skipped", "one_offs", "food", "drinks", ...(sb ? ["symptoms", "bowel_movements"] : []), "notes", ...(c.ownColumns || []).map((m) => q(m.label)), ...(some ? ["logged_with_nutrition"] : []), ...nu.map((x) => x.head)];
  const changesOn = (date) => (c.doseChanges || []).filter((x) => x.date === date).map((x) => `${x.name} ${x.change}${x.reason ? `: ${x.reason}` : ""}`);
  const rows = c.daily.map((d) => [d.date, d.energy, d.inflammation, d.clarity, d.stress, d.flare, d.activity, d.taken, d.differentDoses || [], changesOn(d.date), d.done, d.skipped, d.oneOffs, d.food, d.drinks, ...(sb ? [d.symptoms || [], d.bowel || []] : []), d.notes, ...(c.ownColumns || []).map((m) => d[m.key]), ...(some ? [d.nutOf ? `${d.nutOf[0]} of ${d.nutOf[1]}` : ""] : []), ...nu.map((x) => d[x.field]?.[x.key])].map(q).join(","));
  return [head.join(","), ...rows].join("\n");
}
