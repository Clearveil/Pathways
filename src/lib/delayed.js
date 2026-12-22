// Effects that show up days later, and what tends to come before a symptom.
//
// The trouble with looking for these: there are a lot of things to check
// (every food, drink, supplement, activity, against every rating, over
// several delays), and some of those checks will look meaningful by chance
// alone. So the bar here is deliberately high:
//   - The chance of any false alarm is shared out across every comparison
//     made (a Bonferroni correction): the more checked, the stricter each one.
//   - Ratings run in streaks (a bad day is often followed by another), which
//     makes daily numbers look more certain than they are. Each test is
//     widened by how streaky that rating or symptom actually is.
//   - A difference also has to be big enough to matter (half a point on a
//     rating, 25 percentage points for a symptom).
// The 5% chance of any false alarm is split, in advance, between three
// families: the routine (supplements and medications taken, missed or taken
// at more than the usual dose, and activities) gets 2.5%, foods and drinks
// 1.5%, and symptom patterns 1%. The routine has few things in it and is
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

export const DELAY_WINDOWS = [
  { lo: 2, hi: 3, label: "2–3 days later", within: "2–3 days after", clear: "in the 3 days before" },
  { lo: 1, hi: 7, label: "over the following week", within: "within a week after", clear: "in the week before" },
];
export const LEAD_WINDOWS = [
  { lo: 0, hi: 1, label: "the same day or the day before", clear: "on the same day or the day before" },
  { lo: 2, hi: 7, label: "2–7 days before", clear: "in the week before" },
];
const MIN_SIDE = 8;          // rated days needed on each side of a delayed-effect comparison
const SYM_MIN = 5;           // days with the symptom before it's looked at
const NOISE = 0.5;

// Inverse of the standard normal distribution (Acklam's approximation,
// accurate to about 1e-9), for the stricter bar that many checks need.
export function probit(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) return -probit(1 - p);
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
// The bar in standard errors for a chance `alpha` of any false alarm across `looks` checks.
export const ALPHA = { routine: 0.025, food: 0.015, symptoms: 0.01, foodWithNutrition: 0.0075, nutrition: 0.0075 };
export const zFor = (looks, alpha = 0.05) => probit(1 - alpha / (2 * Math.max(1, looks)));

// How streaky a daily series is: the correlation between one day and the
// next, over pairs of consecutive days that both have a value. 0 to 0.9.
export function streakiness(byDate, valueOf) {
  const xs = [], ys = [];
  Object.keys(byDate).forEach((d) => {
    const n = byDate[addDays(d, 1)]; if (!n) return;
    const a = valueOf(byDate[d]), b = valueOf(n);
    if (a == null || b == null) return;
    xs.push(a); ys.push(b);
  });
  if (xs.length < 8) return 0.5;       // too little to tell: assume fairly streaky
  const m = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  const mx = m(xs), my = m(ys);
  let sxy = 0, sxx = 0, syy = 0;
  xs.forEach((x, k) => { sxy += (x - mx) * (ys[k] - my); sxx += (x - mx) ** 2; syy += (ys[k] - my) ** 2; });
  if (!sxx || !syy) return 0.5;
  return Math.min(0.9, Math.max(0, sxy / Math.sqrt(sxx * syy)));
}

// Two groups of ratings: is the gap beyond chance, given `looks` checks and
// how streaky the rating is? Same small-sample correction as insights.js.
export function clearsBar(xs, ys, looks, rho) {
  const m = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  const spread = (v) => { const c = m(v); return Math.max(0.25, v.length > 1 ? v.reduce((s, x) => s + (x - c) ** 2, 0) / (v.length - 1) : 0.25); };
  const infl = (1 + rho) / (1 - rho);
  const df = (xs.length + ys.length) / infl - 2;
  if (df < 4) return false;
  const z = zFor(looks);
  const bar = z * (1 + (z * z + 1) / (4 * df));
  return Math.abs(m(xs) - m(ys)) >= bar * Math.sqrt(infl * (spread(xs) / xs.length + spread(ys) / ys.length));
}

// The same question for delayed effects, done exactly. The two groups of
// days come in blocks (a week after each extra dose), not mixed at random,
// so a shortcut would understate the uncertainty. Every pair of compared
// days is weighed by how related they are: rho to the power of the days
// between them.
//
// How streaky a rating is (rho) comes from day-to-day changes one and two
// days apart across the whole log: plenty of pairs, so it's stable, and a
// real effect can only push it up (the safe direction). How noisy it is
// (sigma) comes from one-day changes where both days are on the same side
// of the comparison, so the edges of a real effect don't count as noise,
// while drift within a stretch still does.
const dayNo = (d) => dn(d);
export function noiseOf(E, valueOf, groupOf = () => 0) {
  const at = new Map(E.map((e) => [dayNo(e.date), [valueOf(e), groupOf(e)]]).filter(([, [v, g]]) => v != null && g != null));
  let d1 = 0, n1 = 0, d2 = 0, n2 = 0;
  at.forEach(([v, g], t) => {
    const p1 = at.get(t - 1), p2 = at.get(t - 2);
    if (p1 && p1[1] === g) { d1 += (v - p1[0]) ** 2; n1++; }
    if (p2 && p2[1] === g) { d2 += (v - p2[0]) ** 2; n2++; }
  });
  if (n1 < 8 || !d1) return n1 ? { n1, D1: d1 / n1 } : null;
  const D1 = d1 / n1;
  if (n2 < 8) return { n1, D1 };
  const D2 = d2 / n2;
  // D1 = 2s2(1 - rho), D2 = 2s2(1 - rho^2), so D2 / D1 = 1 + rho. Small logs
  // underestimate rho, so it's nudged up to allow for that.
  let rho = D2 / D1 - 1;
  rho = Math.min(0.9, Math.max(0, rho + (1 + 3 * Math.max(0, rho)) / n1));
  return { n1, D1, rho, s2: Math.max(0.25, D1 / (2 * (1 - Math.min(rho, 0.85)))) };
}
// Separate stretches of consecutive days.
const runs = (days) => { const t = days.map((e) => dayNo(e.date)).sort((a, b) => a - b); return t.filter((x, i) => i === 0 || x - t[i - 1] > 1).length; };
export function clearsBarBlocks(A, C, va, vb, valueOf, looks, noise, alpha = 0.05) {
  if (!noise || noise.rho == null) return false;
  const pts = [...A.map((e) => [dayNo(e.date), valueOf(e), 1]), ...C.map((e) => [dayNo(e.date), valueOf(e), -1])].filter((p) => p[1] != null);
  const nA = pts.filter((p) => p[2] > 0).length, nC = pts.length - nA;
  if (nA < 5 || nC < 5 || runs(A) < 3 || runs(C) < 3) return false;
  pts.forEach((p) => { p[2] = p[2] > 0 ? 1 / nA : -1 / nC; });
  const { rho, s2 } = noise;
  let S = 0;
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) S += pts[i][2] * pts[j][2] * rho ** Math.abs(pts[i][0] - pts[j][0]);
  const S0 = 1 / nA + 1 / nC;
  const df = (nA + nC) * S0 / Math.max(S, S0) - 2;
  if (df < 4) return false;
  const z = zFor(looks, alpha);
  const bar = z * (1 + (z * z + 1) / (4 * df));
  // 1.3: a margin because sigma and rho are themselves estimates. Tested on
  // simulated logs, the estimate alone runs about 10% narrow, which at a bar
  // this strict would roughly triple the false alarms.
  return Math.abs(va - vb) >= bar * Math.sqrt(1.3 * s2 * S);
}

// Fisher's exact test, two-sided, for a 2x2 table [[a, b], [c, d]].
const lf = (() => { const t = [0]; for (let i = 1; i <= 2000; i++) t[i] = t[i - 1] + Math.log(i); return (n) => t[Math.min(n, 2000)]; })();
export function fisher(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  const p = (x) => Math.exp(lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x));
  const obs = p(a);
  let sum = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) { const q = p(x); if (q <= obs * (1 + 1e-7)) sum += q; }
  return Math.min(1, sum);
}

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

// Day numbers instead of date strings: this runs a great many times.
const DN = new Map();
const dn = (d) => { let v = DN.get(d); if (v === undefined) { v = Math.round(Date.parse(d + "T12:00:00Z") / 864e5); DN.set(d, v); } return v; };
const daysOf = (x) => x.days || (x.days = new Set([...x.dates].map(dn)));
const hitAt = (x, day, lo, hi) => { const s = daysOf(x), t = dn(day); for (let k = lo; k <= hi; k++) if (s.has(t - k)) return true; return false; };
const avg = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const enough = (vals, days) => vals.length >= Math.max(Math.min(5, days), Math.ceil(days / 2));

// measures: [{ key, label, higherBetter }] (built in and their own)
export function delayedEffects(data, E, measures, exposures, withNutrition = false) {
  const alpha = { ...ALPHA, food: withNutrition ? ALPHA.foodWithNutrition : ALPHA.food };
  const byDate = Object.fromEntries(E.map((e) => [e.date, e]));
  const tries = [];
  exposures.forEach((x) => DELAY_WINDOWS.forEach((w) => {
    const A = E.filter((e) => hitAt(x, e.date, w.lo, w.hi));
    const C = E.filter((e) => !hitAt(x, e.date, 0, w.hi));
    if (A.length < MIN_SIDE || C.length < MIN_SIDE) return;
    measures.forEach((m) => {
      const xs = A.map((e) => ratingOf(e, m.key)).filter((v) => v != null), ys = C.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
      if (!enough(xs, A.length) || !enough(ys, C.length)) return;
      const va = avg(xs), vb = avg(ys);
      tries.push({ x, w, m, A, C, xs, ys, va, vb, g: m.higherBetter ? va - vb : vb - va });
    });
  }));
  const looks = tries.length;
  const fam = { routine: tries.filter((t) => t.x.family === "routine").length, food: tries.filter((t) => t.x.family === "food").length };
  const whole = Object.fromEntries(measures.map((m) => [m.key, noiseOf(E, (e) => ratingOf(e, m.key))]));
  const real = tries.filter((t) => {
    const g = whole[t.m.key];
    if (Math.abs(t.g) < NOISE || !g) return false;
    const inA = new Set(t.A.map((e) => e.date)), inC = new Set(t.C.map((e) => e.date));
    const side = noiseOf(E, (e) => ratingOf(e, t.m.key), (e) => (inA.has(e.date) ? 1 : inC.has(e.date) ? 2 : null));
    const s2 = side && side.n1 >= 8 ? Math.max(0.25, side.D1 / (2 * (1 - Math.min(g.rho, 0.85)))) : g.s2;
    return clearsBarBlocks(t.A, t.C, t.va, t.vb, (e) => ratingOf(e, t.m.key), fam[t.x.family], { rho: g.rho, s2 }, alpha[t.x.family]);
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
  return { checked: exposures.length, looks, fam, found };
}

// What comes before a symptom more (or less) often than chance would allow.
export function symptomLeads(E, exposures) {
  const byDate = Object.fromEntries(E.map((e) => [e.date, e]));
  const syms = new Map();
  E.forEach((e) => (e.symptoms || []).forEach((s) => { const k = norm(s.name); if (!k) return; let v = syms.get(k); if (!v) syms.set(k, (v = { name: s.name.trim(), dates: new Set(), links: {} })); v.dates.add(e.date); (s.triggers || []).forEach((t) => { const lk = norm(t.name); v.links[lk] = (v.links[lk] || 0) + 1; }); }));
  const tries = [];
  [...syms.values()].filter((s) => s.dates.size >= SYM_MIN).forEach((s) => {
    const rho = streakiness(byDate, (e) => (s.dates.has(e.date) ? 1 : 0));
    const k = Math.max(0.1, (1 - rho) / (1 + rho));   // streaky symptoms count as fewer independent days
    exposures.forEach((x) => LEAD_WINDOWS.forEach((w) => {
      const exp = E.filter((e) => hitAt(x, e.date, w.lo, w.hi));
      const un = E.filter((e) => !hitAt(x, e.date, 0, w.hi));
      if (exp.length < 5 || un.length < 5) return;
      const a = exp.filter((e) => s.dates.has(e.date)).length, c = un.filter((e) => s.dates.has(e.date)).length;
      if (a + c < SYM_MIN) return;
      tries.push({ s, x, w, k, a, b: exp.length - a, c, d: un.length - c, r1: a / exp.length, r0: c / un.length });
    }));
  });
  const looks = tries.length;
  const found = [];
  tries.forEach((t) => {
    const diff = t.r1 - t.r0;
    if (Math.abs(diff) < 0.25 || (diff > 0 && t.a < 3)) return;
    const sc = (v) => Math.round(v * t.k);
    if (fisher(sc(t.a), sc(t.b), sc(t.c), sc(t.d)) < ALPHA.symptoms / Math.max(1, looks)) found.push({ ...t, diff });
  });
  // One card per symptom and thing: keep the stronger of the two windows.
  const best = new Map();
  found.forEach((t) => { const k = t.s.name + "|" + t.x.key; const o = best.get(k); if (!o || Math.abs(t.diff) > Math.abs(o.diff)) best.set(k, t); });
  return { symptoms: [...syms.values()].filter((s) => s.dates.size >= SYM_MIN).length, looks, found: [...best.values()] };
}
