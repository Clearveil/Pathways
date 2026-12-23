// How what a person eats lines up with how they feel: their higher-sugar
// days against their lower-sugar days, the same day and the day after.
//
// Only what beats the shuffle test (shuffle.js) gets a card. Mostly this says
// "nothing stood out", and that's the honest answer.
//
// "Higher" and "lower" are always this person's own days, never a
// recommended amount. Pure functions only.
import { addDays } from "./utils.js";
import { ratingOf } from "./measures.js";
import { NUTRIENTS, cleanNutrients } from "./nutrition.js";
import { ALPHA } from "./delayed.js";
import { beatsLuck, dayNo } from "./shuffle.js";

export const MIN_DAYS = 24;          // days with a usable total before a nutrient is looked at
const MIN_SIDE = 8, NOISE = 0.5, SYM_MIN = 5, YEAR = 365;
export const LAGS = [{ lag: 0, label: "the same day", after: "on" }, { lag: 1, label: "the next day", after: "the day after" }];

// A day's total only counts if most of what was eaten lists that nutrient.
// Otherwise a day that was half logged would pass for a day of eating little.
// Drinks add to the total, but plain water with no label doesn't spoil a day.
export function nutrientDays(entries) {
  const out = {};                      // { key: Map(date -> total) }
  (entries || []).forEach((e) => {
    const foods = (e.extras || []).map((x) => ({ n: cleanNutrients(x.nut), q: x.qty || 1 })), all = foods.length + (e.meals || []).length;
    if (foods.length < 2) return;
    const drinks = (e.drinks || []).map((x) => ({ n: cleanNutrients(x.nut), q: x.qty || 1 }));
    NUTRIENTS.forEach(({ key }) => {
      const have = foods.filter((x) => x.n[key] != null);
      if (have.length < 2 || have.length < 0.75 * all) return;
      (out[key] ||= new Map()).set(e.date, [...have, ...drinks.filter((x) => x.n[key] != null)].reduce((s, x) => s + x.n[key] * x.q, 0));
    });
  });
  return out;
}

// The average day over a period, for reports. Same rule as above for which
// days count, so a half-logged day never reads as a day of eating little.
export const MIN_AVG = 3;            // days before an average is worth giving
export function averageDay(entries, { calories = false } = {}) {
  const days = nutrientDays(entries);
  return NUTRIENTS.filter((n) => (calories || n.key !== "calories") && days[n.key]?.size >= MIN_AVG).map((n) => {
    const v = [...days[n.key].values()];
    return { key: n.key, avg: v.reduce((s, x) => s + x, 0) / v.length, min: Math.min(...v), max: Math.max(...v), days: v.length };
  });
}

// The top and bottom third of someone's own days. Null when there are too
// few, or they eat about the same amount every day.
export function thirds(byDate) {
  const v = [...byDate.values()].sort((a, b) => a - b), n = v.length;
  if (n < MIN_DAYS) return null;
  const k = Math.floor(n / 3), low = v[k - 1], high = v[n - k];
  if (!(high > low * 1.25) || high <= 0) return null;
  const side = new Map([...byDate].map(([d, x]) => [d, x >= high ? 1 : x <= low ? 2 : 0]));
  return { low, high, side };
}

// How closely two nutrients rise and fall together, over days with both.
function together(a, b) {
  const p = [...a].filter(([d]) => b.has(d)).map(([d, x]) => [x, b.get(d)]);
  if (p.length < MIN_DAYS) return 0;
  const m = (i) => p.reduce((s, x) => s + x[i], 0) / p.length, ma = m(0), mb = m(1);
  let ab = 0, aa = 0, bb = 0;
  p.forEach(([x, y]) => { ab += (x - ma) * (y - mb); aa += (x - ma) ** 2; bb += (y - mb) ** 2; });
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

const avg = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const norm = (s) => String(s || "").trim().toLowerCase();

// E: rated days. measures: [{ key, label, higherBetter }].
export function nutrientEffects(data, rated, measures, { calories = false } = {}) {
  // The past year at most: recent eating is what matters, and it keeps this quick.
  const last = rated.length ? rated[rated.length - 1].date : "", from = last && addDays(last, 1 - YEAR);
  const E = rated.filter((e) => e.date >= from);
  const days = nutrientDays((data.entries || []).filter((e) => e.date >= from && e.date <= last));
  if (!calories) delete days.calories;
  const usable = Math.max(0, ...Object.values(days).map((m) => m.size));
  const split = NUTRIENTS.filter((n) => days[n.key]).map((n) => ({ n, t: thirds(days[n.key]) })).filter((x) => x.t);
  const syms = new Map();
  E.forEach((e) => (e.symptoms || []).forEach((s) => { const k = norm(s.name); if (k) (syms.get(k) || syms.set(k, { name: s.name.trim(), dates: new Set() }).get(k)).dates.add(e.date); }));
  const often = [...syms.values()].filter((s) => s.dates.size >= SYM_MIN);

  const d0 = E.length ? dayNo(E[0].date) : 0, N = E.length ? dayNo(last) - d0 + 1 : 0;
  const outcomes = [...measures.map((m) => [NOISE, (e) => ratingOf(e, m.key) ?? NaN]), ...often.map((s) => [0.25, (e) => (s.dates.has(e.date) ? 1 : 0)])]
    .map(([min, f]) => { const y = new Float64Array(N).fill(NaN); E.forEach((e) => { y[dayNo(e.date) - d0] = f(e); }); return { y, min }; });
  const sides = [], list = [], tries = [];
  split.forEach(({ n, t }) => LAGS.forEach((w) => {
    const sideOf = (e) => t.side.get(addDays(e.date, -w.lag));
    const A = E.filter((e) => sideOf(e) === 1), C = E.filter((e) => sideOf(e) === 2);
    if (A.length < MIN_SIDE || C.length < MIN_SIDE) return;
    const base = { n, t, w, A, C }, si = sides.length;
    // Every such day on the calendar, rated or not, since shuffled ratings can land on any of them.
    const all = (want) => [...t.side].filter(([, x]) => x === want).map(([d]) => dayNo(d) + w.lag - d0).filter((x) => x >= 0 && x < N);
    sides.push([Int32Array.from(all(1)), Int32Array.from(all(2))]);
    measures.forEach((m, oi) => {
      const xs = A.map((e) => ratingOf(e, m.key)).filter((v) => v != null), ys = C.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
      if (xs.length < Math.max(MIN_SIDE, A.length / 2) || ys.length < Math.max(MIN_SIDE, C.length / 2)) return;
      const va = avg(xs), vb = avg(ys);
      tries.push({ ...base, m, va, vb, g: m.higherBetter ? va - vb : vb - va }); list.push({ si, oi });
    });
    often.forEach((s, k) => {
      const a = A.filter((e) => s.dates.has(e.date)).length, c = C.filter((e) => s.dates.has(e.date)).length;
      if (a + c >= SYM_MIN) { tries.push({ ...base, s, a, c, va: a / A.length, vb: c / C.length, g: c / C.length - a / A.length }); list.push({ si, oi: measures.length + k }); }
    });
  }));
  const big = (t) => (t.s ? Math.abs(t.g) >= 0.25 && Math.max(t.a, t.c) >= 3 : Math.abs(t.g) >= NOISE);
  const ok = beatsLuck(N, sides, outcomes, list, ALPHA.nutrition);
  const real = tries.filter((t, k) => ok[k] && big(t));

  // One card per nutrient, strongest first (a symptom gap of 25 points counts
  // like half a rating point). Nutrients that rise and fall together can't be
  // told apart, so they share the strongest one's card.
  const size = (t) => Math.abs(t.g) * (t.s ? 2 : 1), byN = new Map();
  real.sort((a, b) => size(b) - size(a)).forEach((t) => (byN.get(t.n.key) || byN.set(t.n.key, []).get(t.n.key)).push(t));
  const found = [], used = new Set();
  [...byN.values()].forEach(([top, ...rest]) => {
    if (used.has(top.n.key)) return;
    const linked = split.filter((x) => x.n.key !== top.n.key && Math.abs(together(days[top.n.key], days[x.n.key])) >= 0.6);
    linked.forEach((x) => used.add(x.n.key)); used.add(top.n.key);
    const what = (t) => t.s?.name || t.m.key, seen = new Set([what(top)]);
    found.push({ top, others: rest.filter((t) => !seen.has(what(t)) && seen.add(what(t))), split: rest.some((t) => Math.sign(t.g) !== Math.sign(top.g)), linked: linked.map((x) => x.n) });
  });
  return { usable, checked: split.map((x) => x.n), looks: tries.length, found };
}
