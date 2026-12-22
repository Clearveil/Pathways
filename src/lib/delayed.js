// Effects that show up days later, and what tends to come before a symptom.
//
// The trouble with looking for these: there are a lot of things to check
// (every food, drink, supplement, activity, against every rating, over
// several delays), and some of those checks will look meaningful by chance
// alone. So the bar here is deliberately high:
//   - It has to beat a shuffle test (shuffle.js), which allows for how many
//     things were checked and for ratings running in streaks (a bad day is
//     often followed by another).
//   - A difference also has to be big enough to matter (half a point on a
//     rating, 25 percentage points for a symptom).
// The 5% chance of any false alarm is split, in advance, between four
// families: the routine (supplements and medications taken, missed or taken
// at more than the usual dose, and activities) gets 2%, foods and drinks
// 1.5%, symptom patterns 1%, and days of the week 0.5%. Foods and drinks are also checked the same day
// and the next day, since they don't get cards of their own. The routine has few things in it and is
// what a person changes on purpose, so it isn't drowned out by dozens of
// foods; foods and drinks stay strict because there are so many. Someone
// whose nutrition is also compared (nutrients.js) has the foods-and-drinks
// share split evenly between the two, so the total stays at 5%.
// Only what clears all of that becomes a card. Everything else is summed up
// in one note, so the page never fills with maybes.
//
// Pure functions only.
import { addDays, offPlanDoses, scheduledOn, usesStatus } from "./utils.js";
import { ratingOf } from "./measures.js";
import { beatsLuck, dayNo } from "./shuffle.js";

export const DELAY_WINDOWS = [
  { lo: 2, hi: 3, label: "2–3 days later", within: "2–3 days after", clear: "in the 3 days before" },
  { lo: 1, hi: 7, label: "over the following week", within: "within a week after", clear: "in the week before" },
];
// Foods and drinks only. Compared with the days something else was logged.
export const NEAR_WINDOWS = [
  { lo: 0, hi: 0, near: true, label: "the same day" },
  { lo: 1, hi: 1, near: true, label: "the next day" },
];
export const LEAD_WINDOWS = [
  { lo: 0, hi: 1, label: "the same day or the day before", clear: "on the same day or the day before" },
  { lo: 2, hi: 7, label: "2–7 days before", clear: "in the week before" },
];
const MIN_SIDE = 8;          // rated days needed on each side of a delayed-effect comparison
const SYM_MIN = 5;           // days with the symptom before it's looked at
const NOISE = 0.5, SYM_GAP = 0.25;
const YEAR = 365;            // the past year at most: recent habits are what matter, and it keeps this quick
const MOST = 60;             // the foods and drinks had most often, for the same reason

export const ALPHA = { routine: 0.02, food: 0.015, symptoms: 0.01, weekday: 0.005, foodWithNutrition: 0.0075, nutrition: 0.0075 };

const norm = (s) => String(s || "").trim().toLowerCase();

// Everything repeated enough to check: what was eaten, drunk, done or taken,
// on which dates. Things logged on days without ratings still count as
// having happened. Missing a scheduled supplement or medication only counts
// on rated days: an empty day says nothing about what was taken.
export function exposuresOf(data, rated) {
  const map = new Map();
  // label: card title. phrase: "within a week after {phrase}". without:
  // "days without {without}". names: what a person might type as a cause.
  const add = (key, label, phrase, names, date, without = label) => {
    let x = map.get(key);
    if (!x) map.set(key, (x = { key, label, phrase, names, without, family: /^(food|drink):/.test(key) ? "food" : "routine", dates: new Set() }));
    x.dates.add(date);
  };
  const byId = Object.fromEntries((data.interventions || []).map((i) => [i.id, i]));
  const ratedDates = new Set(rated.map((e) => e.date));
  (data.entries || []).forEach((e) => {
    if (ratedDates.has(e.date)) {
      (data.interventions || []).filter((i) => !usesStatus(i) && i.start && i.start <= e.date && (!i.end || i.end >= e.date) && scheduledOn(i, e.date) && !(e.taken || []).includes(i.id))
        .forEach((i) => add("miss:" + i.id, `Missing ${i.name}`, `missing ${i.name}`, [], e.date, `a missed ${i.name} dose`));
    }
    offPlanDoses(data, e).filter((x) => x.more).forEach((x) => add("more:" + x.id, `More ${x.name} than usual`, `taking more ${x.name} than usual`, [], e.date, `extra ${x.name}`));
    (e.taken || []).forEach((id) => byId[id] && add("took:" + id, byId[id].name, `taking ${byId[id].name}`, [byId[id].name], e.date));
    Object.entries(e.activityStatus || {}).forEach(([id, st]) => (st === "done" || st === "modified") && byId[id] && add("did:" + id, byId[id].name, byId[id].name, [byId[id].name], e.date));
    (e.extraWorkouts || []).forEach((x) => norm(x.workout) && add("wo:" + norm(x.workout), x.workout.trim(), x.workout.trim(), [x.workout], e.date));
    (e.drinks || []).forEach((x) => norm(x.name) && add("drink:" + norm(x.name), x.name.trim(), `drinking ${x.name.trim()}`, [x.name], e.date));
    (e.extras || []).forEach((x) => norm(x.items) && add("food:" + norm(x.items), x.items.trim(), `eating ${x.items.trim()}`, [x.items], e.date));
    (e.routineExtras || []).forEach((x) => norm(x.name) && add("rx:" + norm(x.name), x.name.trim(), `taking ${x.name.trim()}`, [x.name], e.date));
    if (e.activity === "hard") add("hard", "Hard activity", "a hard activity day", [], e.date, "a hard day");
  });
  return [...map.values()].filter((x) => x.dates.size >= 4);
}

const recent = (E) => { const last = E.length ? E[E.length - 1].date : "", from = last && addDays(last, 1 - YEAR); return E.filter((e) => e.date >= from); };
// Everything by day number, counted from the first rated day.
function calendar(E) {
  const d0 = E.length ? dayNo(E[0].date) : 0, N = E.length ? dayNo(E[E.length - 1].date) - d0 + 1 : 0;
  return { N, at: (d) => dayNo(d) - d0, series: (f) => { const y = new Float64Array(N).fill(NaN); E.forEach((e) => { y[dayNo(e.date) - d0] = f(e) ?? NaN; }); return y; } };
}
// The days (rated or not) that fall in a window after something, and the days
// clear of it. known: for foods, the days something was logged, so a day
// nobody wrote down isn't counted as a day without it.
function windowDays(cal, x, w, known) {
  const on = new Set([...x.dates].map(cal.at)), hit = (t, lo, hi) => { for (let k = lo; k <= hi; k++) if (on.has(t - k)) return true; return false; };
  const A = [], C = [];
  for (let t = 0; t < cal.N; t++) {
    if (hit(t, w.lo, w.hi)) A.push(t);
    else if (!hit(t, w.near ? w.lo : 0, w.hi) && (!w.near || known.has(t - w.lo))) C.push(t);
  }
  return [Int32Array.from(A), Int32Array.from(C)];
}
// Separate stretches of consecutive days.
const runs = (t) => t.filter((x, i) => i === 0 || x - t[i - 1] > 1).length;
const avg = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const enough = (vals, days) => vals.length >= Math.max(Math.min(5, days), Math.ceil(days / 2));

// measures: [{ key, label, higherBetter }] (built in and their own)
export function delayedEffects(data, rated, measures, exposures, withNutrition = false) {
  const alpha = { routine: ALPHA.routine, food: withNutrition ? ALPHA.foodWithNutrition : ALPHA.food };
  const E = recent(rated), cal = calendar(E), day = new Map(E.map((e) => [cal.at(e.date), e]));
  const known = new Set((data.entries || []).filter((e) => (e.extras || []).length || (e.drinks || []).length || (e.meals || []).length).map((e) => cal.at(e.date)));
  const outcomes = measures.map((m) => ({ y: cal.series((e) => ratingOf(e, m.key)), min: NOISE }));
  const foods = exposures.filter((x) => x.family === "food").sort((a, b) => b.dates.size - a.dates.size).slice(0, MOST);
  const real = [], fam = {}, checked = new Set();
  [["routine", exposures.filter((x) => x.family === "routine"), DELAY_WINDOWS], ["food", foods, [...NEAR_WINDOWS, ...DELAY_WINDOWS]]].forEach(([family, things, windows]) => {
    const tries = [], sides = [], list = [];
    things.forEach((x) => windows.forEach((w) => {
      const side = windowDays(cal, x, w, known), [A, C] = side.map((t) => [...t].map((d) => day.get(d)).filter(Boolean));
      if (A.length < MIN_SIDE || C.length < MIN_SIDE) return;
      const apart = runs([...side[0]]) >= 3 && runs([...side[1]]) >= 3;   // one long stretch proves nothing
      sides.push(side);
      measures.forEach((m, oi) => {
        const xs = A.map((e) => ratingOf(e, m.key)).filter((v) => v != null), ys = C.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
        if (!enough(xs, A.length) || !enough(ys, C.length)) return;
        const va = avg(xs), vb = avg(ys);
        tries.push({ x, w, m, A, C, xs, ys, va, vb, apart, g: m.higherBetter ? va - vb : vb - va });
        list.push({ si: sides.length - 1, oi }); checked.add(x.key);
      });
    }));
    fam[family] = tries.length;
    const ok = beatsLuck(cal.N, sides, outcomes, list, alpha[family]);
    real.push(...tries.filter((t, k) => ok[k] && t.apart && Math.abs(t.g) >= NOISE));
  });
  // One card per thing: its strongest result, with anything else that cleared the bar.
  const byX = new Map();
  real.forEach((t) => { const k = t.x.key; (byX.get(k) || byX.set(k, []).get(k)).push(t); });
  const found = [...byX.values()].map((ts) => {
    ts.sort((a, b) => Math.abs(b.g) - Math.abs(a.g));
    const top = ts[0];
    const others = ts.slice(1).filter((t) => !(t.m.key === top.m.key));
    const split = ts.some((t) => Math.sign(t.g) !== Math.sign(top.g));
    return { top, others, split };
  });
  const eaten = foods.filter((x) => checked.has(x.key));
  return { checked: checked.size, looks: fam.routine + fam.food, fam, found, foods: eaten.filter((x) => x.key.startsWith("food:")), drinks: eaten.filter((x) => x.key.startsWith("drink:")) };
}

// Does one day of the week really differ from the others? There's always a
// best and a worst weekday, so naming them proves nothing. Each weekday is
// compared with the rest of the week, on every rating.
const WEEKDAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
export function weekdayPattern(rated, measures) {
  const E = recent(rated), cal = calendar(E), dow = (e) => new Date(e.date + "T12:00:00Z").getUTCDay();
  const first = E.length ? dow(E[0]) : 0, sides = [], list = [], tries = [];
  const outcomes = measures.map((m) => ({ y: cal.series((e) => ratingOf(e, m.key)), min: NOISE }));
  WEEKDAYS.forEach((name, d) => {
    const days = [...Array(cal.N).keys()], on = (t) => (first + t) % 7 === d, A = E.filter((e) => dow(e) === d), C = E.filter((e) => dow(e) !== d);
    if (A.length < 5) return;
    sides.push([Int32Array.from(days.filter(on)), Int32Array.from(days.filter((t) => !on(t)))]);
    measures.forEach((m, oi) => {
      const xs = A.map((e) => ratingOf(e, m.key)).filter((v) => v != null), ys = C.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
      if (!enough(xs, A.length) || !enough(ys, C.length)) return;
      const va = avg(xs), vb = avg(ys);
      tries.push({ name, m, va, vb, na: xs.length, nb: ys.length, g: m.higherBetter ? va - vb : vb - va }); list.push({ si: sides.length - 1, oi });
    });
  });
  const ok = beatsLuck(cal.N, sides, outcomes, list, ALPHA.weekday, true);
  return { looks: tries.length, found: tries.filter((t, k) => ok[k] && Math.abs(t.g) >= NOISE).sort((a, b) => Math.abs(b.g) - Math.abs(a.g)) };
}

// What comes before a symptom more (or less) often than chance would allow.
export function symptomLeads(rated, exposures) {
  const E = recent(rated), cal = calendar(E), day = new Map(E.map((e) => [cal.at(e.date), e]));
  const syms = new Map();
  E.forEach((e) => (e.symptoms || []).forEach((s) => { const k = norm(s.name); if (!k) return; let v = syms.get(k); if (!v) syms.set(k, (v = { name: s.name.trim(), dates: new Set(), links: {} })); v.dates.add(e.date); (s.triggers || []).forEach((t) => { const lk = norm(t.name); v.links[lk] = (v.links[lk] || 0) + 1; }); }));
  const often = [...syms.values()].filter((s) => s.dates.size >= SYM_MIN);
  const outcomes = often.map((s) => ({ y: cal.series((e) => (s.dates.has(e.date) ? 1 : 0)), min: SYM_GAP }));
  const tries = [], sides = [], list = [];
  if (often.length) exposures.forEach((x) => LEAD_WINDOWS.forEach((w) => {
    const side = windowDays(cal, x, w), [exp, un] = side.map((t) => [...t].map((d) => day.get(d)).filter(Boolean));
    if (exp.length < 5 || un.length < 5) return;
    sides.push(side);
    often.forEach((s, oi) => {
      const a = exp.filter((e) => s.dates.has(e.date)).length, c = un.filter((e) => s.dates.has(e.date)).length;
      if (a + c < SYM_MIN) return;
      tries.push({ s, x, w, a, b: exp.length - a, c, d: un.length - c, r1: a / exp.length, r0: c / un.length }); list.push({ si: sides.length - 1, oi });
    });
  }));
  const ok = beatsLuck(cal.N, sides, outcomes, list, ALPHA.symptoms);
  const found = tries.map((t) => ({ ...t, diff: t.r1 - t.r0 })).filter((t, k) => ok[k] && Math.abs(t.diff) >= SYM_GAP && (t.diff < 0 || t.a >= 3));
  // One card per symptom and thing: keep the stronger of the two windows.
  const best = new Map();
  found.forEach((t) => { const k = t.s.name + "|" + t.x.key; const o = best.get(k); if (!o || Math.abs(t.diff) > Math.abs(o.diff)) best.set(k, t); });
  return { symptoms: often.length, looks: tries.length, found: [...best.values()] };
}
