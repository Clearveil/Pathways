// How what a person eats lines up with how they feel: their higher-sugar
// days against their lower-sugar days, the same day and the day after.
//
// Many things are checked, so some will look meaningful by chance. The guard
// here is a shuffle test. The ratings are cut into stretches of a few weeks
// and put back in a random order, over and over, against the same food. That
// keeps streaks (a flare lasting days) and nutrients that move together just
// as they were, but breaks any real link between the two. A pattern gets a
// card only if it beats the single most striking thing found in nearly all
// of those shuffles, which covers every comparison at once. It also has to be
// big enough to matter. Mostly this says "nothing stood out", and that's the
// honest answer.
//
// (delayed.js uses a formula for streaks instead. Tested on simulated logs,
// that formula raised false alarms here for people with long flares.)
//
// "Higher" and "lower" are always this person's own days, never a
// recommended amount. Pure functions only.
import { addDays } from "./utils.js";
import { ratingOf } from "./measures.js";
import { NUTRIENTS, cleanNutrients } from "./nutrition.js";
import { ALPHA } from "./delayed.js";

export const MIN_DAYS = 24;          // days with a usable total before a nutrient is looked at
const MIN_SIDE = 8, NOISE = 0.5, SYM_MIN = 5, SHUFFLES = 1200, YEAR = 365;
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

const dayNo = (d) => Math.round(Date.parse(d + "T12:00:00Z") / 864e5);
// Fixed seed: the same log always gives the same answer.
const dice = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// One shuffle of N days: start somewhere at random, cut into stretches, and
// reorder them, each one sometimes run backwards.
function shuffled(N, len, rnd, out) {
  const start = Math.floor(rnd() * N), count = Math.max(2, Math.round(N / len)), order = [...Array(count).keys()];
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let k = 0;
  order.forEach((b) => { const lo = Math.floor((b * N) / count), hi = Math.floor(((b + 1) * N) / count), back = rnd() < 0.5; for (let i = lo; i < hi; i++) out[k++] = (start + (back ? hi - 1 - (i - lo) : i)) % N; });
}
// For each comparison, the chance of anything at all this striking turning up
// by luck. sides: [[high day numbers], [low day numbers]] per split.
// outcomes: arrays with one value per day, NaN where there's none.
function luck(N, sides, outcomes, list) {
  const gapsFor = (idx, gaps) => {
    let c = 0;
    for (const { si, oi } of list) {
      const [H, L] = sides[si], y = outcomes[oi];
      let a = 0, na = 0, b = 0, nb = 0;
      for (let i = 0; i < H.length; i++) { const v = y[idx[H[i]]]; if (v === v) { a += v; na++; } }
      for (let i = 0; i < L.length; i++) { const v = y[idx[L[i]]]; if (v === v) { b += v; nb++; } }
      gaps[c++] = na > 3 && nb > 3 ? a / na - b / nb : 0;
    }
  };
  const M = list.length, len = Math.max(14, Math.ceil(N / 8)), rnd = dice(N * 31 + M), idx = new Int32Array(N);
  const seen = Float64Array.from({ length: M }), all = [], sum = new Float64Array(M);
  for (let i = 0; i < N; i++) idx[i] = i;
  gapsFor(idx, seen);
  for (let k = 0; k < SHUFFLES; k++) { shuffled(N, len, rnd, idx); const g = new Float64Array(M); gapsFor(idx, g); all.push(g); for (let c = 0; c < M; c++) sum[c] += g[c] * g[c]; }
  // Each gap is judged against how much it usually moves under shuffling.
  const sd = Array.from(sum, (x) => Math.sqrt(x / SHUFFLES) || Infinity);
  const top = all.map((g) => { let m = 0; for (let c = 0; c < M; c++) { const z = Math.abs(g[c]) / sd[c]; if (z > m) m = z; } return m; }).sort((a, b) => a - b);
  return Array.from(seen, (g, c) => { const z = Math.abs(g) / sd[c]; let lo = 0, hi = top.length; while (lo < hi) { const m = (lo + hi) >> 1; if (top[m] < z) lo = m + 1; else hi = m; } return (1 + top.length - lo) / (1 + top.length); });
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
  const outcomes = [...measures.map((m) => [m, (e) => ratingOf(e, m.key) ?? NaN]), ...often.map((s) => [s, (e) => (s.dates.has(e.date) ? 1 : 0)])]
    .map(([, f]) => { const y = new Float64Array(N).fill(NaN); E.forEach((e) => { y[dayNo(e.date) - d0] = f(e); }); return y; });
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
  // Nothing big enough to matter: no need to shuffle.
  const big = (t) => (t.s ? Math.abs(t.g) >= 0.25 && Math.max(t.a, t.c) >= 3 : Math.abs(t.g) >= NOISE);
  const p = tries.some(big) ? luck(N, sides, outcomes, list) : [];
  const real = tries.filter((t, k) => big(t) && p[k] <= ALPHA.nutrition * 0.6);   // 0.6: a margin, since cutting a log into stretches loosens it a little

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
