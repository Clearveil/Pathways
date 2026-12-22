// Is a pattern real, or the kind of thing luck throws up?
//
// Insights check hundreds of things, so some will look meaningful by chance.
// This is a shuffle test. The ratings are cut into stretches of a few weeks
// and put back in a random order, over and over, against the same food,
// supplements and activity. That keeps streaks (a flare lasting days) and
// things that go together just as they were, but breaks any real link between
// the two. A pattern counts only if it beats the single most striking thing
// found in nearly all of those shuffles, which covers every comparison at
// once.
//
// It replaced a formula that allowed for streaks. On simulated logs where
// nothing had any effect, the formula made a false claim for up to 4 in 10
// people with long flares.
//
// Pure functions only, and a fixed seed: the same log always gives the same
// answer.
const SHUFFLES = 1200, FIRST = 200;
export const MARGIN = 0.6;   // the bar is a little stricter than asked for, since cutting a log into stretches loosens it slightly

export const dayNo = (d) => Math.round(Date.parse(d + "T12:00:00Z") / 864e5);
const dice = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// One shuffle of N days: start somewhere at random, cut into stretches, and
// reorder them, each one sometimes run backwards.
function shuffled(N, len, rnd, out) {
  const start = Math.floor(rnd() * N), count = Math.max(2, Math.round(N / len)), order = [...Array(count).keys()];
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let k = 0;
  order.forEach((b) => { const lo = Math.floor((b * N) / count), hi = Math.floor(((b + 1) * N) / count), back = rnd() < 0.5; for (let i = lo; i < hi; i++) out[k++] = (start + (back ? hi - 1 - (i - lo) : i)) % N; });
}

// For the days of the week, moving whole stretches could leave a weekly rhythm
// standing. Instead each week keeps its own ratings, turned round by a random
// number of days, so no weekday lines up with itself from week to week.
function turned(N, rnd, out) {
  for (let w = 0; w < N; w += 7) { const len = Math.min(7, N - w), by = Math.floor(rnd() * len); for (let i = 0; i < len; i++) out[w + i] = w + ((i + by) % len); }
}

// Takes out a slow drift across the whole log. Someone gradually getting
// better while their diet gradually changes would otherwise look like proof.
function level(y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < y.length; i++) if (y[i] === y[i]) { n++; sx += i; sy += y[i]; sxx += i * i; sxy += i * y[i]; }
  const d = n * sxx - sx * sx, b = n > 2 && d ? (n * sxy - sx * sy) / d : 0, a = n ? (sy - b * sx) / n : 0;
  return y.map((v, i) => v - a - b * i);
}

// Which comparisons beat luck? Returns true or false for each one in `list`.
//   sides     [[day numbers with it], [day numbers without it]]
//   outcomes  { y: one value per day, NaN where there's none; min: the
//             smallest gap that matters }
//   list      { si, oi }: which side is compared on which outcome
//   alpha     the chance of any false claim at all, across the whole list
//   weekly    comparing days of the week, so shuffle within each week
export function beatsLuck(N, sides, outcomes, list, alpha, weekly = false) {
  const M = list.length, bar = alpha * MARGIN;
  if (!M || N < 14) return list.map(() => false);
  const ys = outcomes.map((o) => level(o.y)), val = ys.map((y) => y.map((v) => (v === v ? v : 0))), has = ys.map((y) => y.map((v) => (v === v ? 1 : 0)));
  const pv = ys.map(() => new Float64Array(N)), ph = ys.map(() => new Float64Array(N)), idx = new Int32Array(N);
  const gapsFor = (g) => {
    for (let o = 0; o < ys.length; o++) for (let i = 0; i < N; i++) { pv[o][i] = val[o][idx[i]]; ph[o][i] = has[o][idx[i]]; }
    for (let c = 0; c < M; c++) {
      const [A, C] = sides[list[c].si], v = pv[list[c].oi], h = ph[list[c].oi];
      let a = 0, na = 0, b = 0, nb = 0;
      for (let i = 0; i < A.length; i++) { a += v[A[i]]; na += h[A[i]]; }
      for (let i = 0; i < C.length; i++) { b += v[C[i]]; nb += h[C[i]]; }
      g[c] = na > 3 && nb > 3 ? a / na - b / nb : 0;
    }
    return g;
  };
  for (let i = 0; i < N; i++) idx[i] = i;
  const seen = gapsFor(new Float64Array(M)), min = list.map((l) => outcomes[l.oi].min);
  if (!seen.some((g, c) => Math.abs(g) >= min[c])) return list.map(() => false);   // nothing big enough to matter
  const rnd = dice(N * 31 + M), len = Math.max(14, Math.ceil(N / 8));
  const next = () => { if (weekly) turned(N, rnd, idx); else shuffled(N, len, rnd, idx); return gapsFor(new Float64Array(M)); };
  // Each gap is judged against how much it usually moves under shuffling, and
  // one too small to matter never counts, in the real log or a shuffled one.
  const first = Array.from({ length: FIRST }, next);
  const sd = list.map((_, c) => Math.sqrt(first.reduce((s, g) => s + g[c] * g[c], 0) / FIRST) || Infinity);
  const size = (g, c) => (Math.abs(g[c]) >= min[c] ? Math.abs(g[c]) / sd[c] : 0);
  const most = (g) => { let m = 0; for (let c = 0; c < M; c++) { const z = size(g, c); if (z > m) m = z; } return m; };
  const tops = first.map(most), best = most(seen), allowed = bar * (SHUFFLES + 1) - 1;
  let beaten = tops.filter((t) => t >= best).length;
  // Stop early once even the most striking pattern can't make it.
  while (tops.length < SHUFFLES && beaten <= allowed) { const t = most(next()); tops.push(t); if (t >= best) beaten++; }
  if (beaten > allowed) return list.map(() => false);
  return list.map((_, c) => { const z = size(seen, c); return z > 0 && tops.filter((t) => t >= z).length <= allowed; });
}
