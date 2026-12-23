// Insights are arithmetic over small samples. They must say "not enough data"
// when that is true and "no clear difference" when that is the result.
// Never inflate a weak signal into a recommendation.
//
// Every card carries the numbers it was judged on, and its group is computed
// from those numbers, never from its wording:
//   effect  the biggest gap on any of the four measures, in rating points
//           (energy, inflammation, clarity, stress; positive = better)
//   n       rated days on the smaller side of the comparison
//   span    calendar days the comparison covers
// The verdict sentence on each card uses the same thresholds as the group,
// so a card can't say "no clear difference" and sit under Macro.
//
// A person can also rate up to 10 things of their own. Those are compared in
// every card too, but have to clear a higher bar before they can lead one:
// with 14 ratings, the biggest gap would often be plain chance. See ownGap.

import { CORE_MEASURES, ownMeasures, ratingOf } from "./measures.js";
import { bristolGroup } from "./symptoms.js";
import { nutrientEffects, MIN_DAYS } from "./nutrients.js";
import { showAmount } from "./nutrition.js";
import { exposuresOf, delayedEffects, symptomLeads, weekdayPattern } from "./delayed.js";
import { today, addDays, mealsOn, workoutsOn, logged, adherence, usesStatus, scheduledOn, changesOf, testWindows, testStart, offPlanDoses, isActivity } from "./utils.js";

export const NOISE = 0.5;  // under this, day-to-day noise
export const CLEAR = 1.0;  // at or over this (with enough days), a clear gap

export const GROUPS = [
  { key: "macro", label: "Macro", hint: "Big or long-running: a gap of 1 point or more on a measure with at least 10 days on each side, or a steady shift across a month or more." },
  { key: "micro", label: "Micro", hint: "Smaller, earlier or mixed: a gap of half a point to a point, a bigger gap seen on only a few days, or results that point different ways. Worth watching, not acting on yet." },
  { key: "none", label: "No clear difference", hint: "Enough days on each side, and the gap is under half a point. That's a real result: this probably isn't moving anything." },
  { key: "collecting", label: "Still collecting", hint: "Not enough days yet to compare honestly." },
  { key: "notes", label: "Notes", hint: "Counts and reminders, not comparisons." },
];

// A rating only counts in a comparison if it was filled in on enough of the
// days on that side: at least five (or every day, for smaller groups) and at
// least half. Otherwise one or two filled-in days would speak for them all.
const needed = (a) => Math.max(Math.min(5, a.length), Math.ceil(a.length / 2));

// How far apart two averages must be, in standard errors, before a person's
// own measure is called different. It rises with the number of measures
// being looked at (a 5% chance of a false alarm, shared between them) and
// for small groups. Daily ratings aren't independent, so this is a guard
// against noise, not a proof.
const Z = [1.96, 2.241, 2.394, 2.498, 2.576, 2.638, 2.69, 2.734, 2.773, 2.807];
export function beyondChance(xs, ys, looks) {
  const m = (v) => v.reduce((s, x) => s + x, 0) / v.length;
  // Whole-number ratings can repeat exactly; never treat that as zero noise.
  const spread = (v) => { const c = m(v); return Math.max(0.25, v.length > 1 ? v.reduce((s, x) => s + (x - c) ** 2, 0) / (v.length - 1) : 0.25); };
  const df = xs.length + ys.length - 2;
  if (df < 4) return false;
  const z = Z[Math.min(Math.max(looks, 1), Z.length) - 1];
  const bar = z * (1 + (z * z + 1) / (4 * df));
  return Math.abs(m(xs) - m(ys)) >= bar * Math.sqrt(spread(xs) / xs.length + spread(ys) / ys.length);
}

export function classify(c) {
  if (c.kind === "info") return "notes";
  if (c.kind === "waiting") return "collecting";
  const e = Math.abs(c.effect || 0), n = c.n || 0;
  if (n < 3) return "collecting";
  if (!c.mixed && e >= CLEAR && n >= 10) return "macro";
  if (!c.mixed && (c.span || 0) >= 28 && e >= 0.7 && n >= 14) return "macro";
  if (e >= NOISE) return "micro";
  return n >= 5 ? "none" : "collecting";
}

// asOf: the day to read "now" as (a report ending in the past uses its end date).
// nutrition: { calories } for someone in Detailed food tracking, else left out.
export function buildInsights(data, { asOf, nutrition } = {}) {
  const T = asOf || today();
  const out = [];
  const E = data.entries.filter(logged);   // a day counts only once its ratings are filled in
  const n = E.length;
  const avg = (a) => a.length ? a.reduce((s, e) => s + e.energy, 0) / a.length : null;
  const flareRate = (a) => a.length ? a.filter((e) => e.flare).length / a.length : null;
  const rated = (k, a) => a.map((e) => ratingOf(e, k)).filter((v) => v != null);
  const mean = (k) => (a) => { const v = rated(k, a); return v.length && v.length >= needed(a) ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  // Their own measures, once there's anything rated to compare.
  const own = ownMeasures(data).filter((m) => rated(m.key, E).length >= 5);
  const ownGap = (a, b) => own.map((m) => {
    const va = mean(m.key)(a), vb = mean(m.key)(b);
    if (va == null || vb == null) return null;
    const g = m.higherBetter ? va - vb : vb - va, xs = rated(m.key, a), ys = rated(m.key, b);
    return { g, label: m.label, va, vb, n: Math.min(xs.length, ys.length), real: Math.abs(g) >= NOISE && beyondChance(xs, ys, own.length) };
  }).filter(Boolean);
  const ownTxt = (a, b) => {
    const r = ownGap(a, b);
    // Numbers for what moved; just the names of what didn't, so ten of them
    // don't bury the one that matters.
    const moved = r.filter((x) => Math.abs(x.g) >= NOISE).sort((x, y) => y.real - x.real || Math.abs(y.g) - Math.abs(x.g)), still = r.filter((x) => Math.abs(x.g) < NOISE);
    return (moved.length ? ` Your own ratings: ${moved.map((x) => `${x.label} ${x.va.toFixed(1)} vs ${x.vb.toFixed(1)} (${x.real ? (x.g > 0 ? "better" : "worse") : "could be chance"})`).join("; ")}.` : "")
      + (still.length ? ` No clear difference in ${still.map((x) => x.label).join(", ")}.` : "");
  };
  const inf = mean("inflammation"), clar = mean("clarity"), strs = mean("stress");
  // Secondary measures appended to every comparison.
  const infTxt = (a, b) =>
    ((inf(a) != null && inf(b) != null) ? ` Inflammation ${inf(a).toFixed(1)} vs ${inf(b).toFixed(1)}.` : "") +
    ((clar(a) != null && clar(b) != null) ? ` Mental clarity ${clar(a).toFixed(1)} vs ${clar(b).toFixed(1)}.` : "") +
    ((strs(a) != null && strs(b) != null) ? ` Stress ${strs(a).toFixed(1)} vs ${strs(b).toFixed(1)}.` : "") + ownTxt(a, b);
  const byDate = Object.fromEntries(E.map((e) => [e.date, e]));
  const nextDays = (arr) => arr.map((e) => byDate[addDays(e.date, 1)]).filter(Boolean);
  // "Unplanned" food only means something on a day that had a meal plan.
  // Without one, everything eaten is added by hand, and a day with no food
  // written down is a day nobody logged food, not a day of eating well.
  const hadPlan = (e) => !!mealsOn(data, e, e.date);
  const P = E.filter(hadPlan);
  const prevDays = (arr) => arr.map((e) => byDate[addDays(e.date, -1)]).filter(Boolean);
  // Biggest gap across the four measures, signed so positive = better for
  // `a`, with the measure that produced it so the card can name it. One of
  // their own measures can lead instead, but only if it's beyond chance. If
  // the two point opposite ways, the result is split and never Macro.
  const MEAS = CORE_MEASURES.map((m) => [m.label.toLowerCase(), mean(m.key), m.higherBetter, m.key]);
  const gapInfo = (a, b) => {
    let best = { g: 0, label: "", va: null, vb: null };
    MEAS.forEach(([label, fn, higherBetter, key]) => {
      const va = fn(a), vb = fn(b);
      if (va == null || vb == null) return;
      const g = higherBetter ? va - vb : vb - va;
      if (Math.abs(g) > Math.abs(best.g)) best = { g, label, va, vb, key, n: Math.min(rated(key, a).length, rated(key, b).length) };
    });
    const real = ownGap(a, b).filter((x) => x.real).sort((x, y) => Math.abs(y.g) - Math.abs(x.g));
    const top = real.length && Math.abs(real[0].g) > Math.abs(best.g) ? real[0] : best;
    // A built-in rating only counts against a real change in one of their own
    // if it leads the card, or is beyond chance itself.
    const counts = Math.abs(best.g) >= NOISE && (top === best || beyondChance(rated(best.key, a), rated(best.key, b), MEAS.length));
    const all = [...(counts ? [best] : []), ...real];
    const up = all.find((x) => x.g > 0), down = all.find((x) => x.g < 0);
    return real.length && up && down ? { ...top, split: { up, down } } : top;
  };
  // Never suggests stopping or changing a medication. That's between the
  // person and whoever prescribes it.
  const isMed = (i) => i.type === "medication", ASK = "Don't stop or change it on your own: take this to whoever prescribes it.";
  const gap = (a, b) => gapInfo(a, b).g;
  // Same day and next day can disagree. Then the result is "mixed": named
  // as such, and never promoted to Macro.
  const pickGap = (sameI, nextI) => {
    const gi = nextI && Math.abs(nextI.g) > Math.abs(sameI.g) ? nextI : sameI;
    const mixed = !!nextI && Math.abs(sameI.g) >= NOISE && Math.abs(nextI.g) >= NOISE && Math.sign(sameI.g) !== Math.sign(nextI.g);
    return { ...gi, mixed, sameI, nextI };
  };
  const pair = (x) => `${x.label} ${x.g > 0 ? "better" : "worse"} (${x.va.toFixed(1)} vs ${x.vb.toFixed(1)})`;
  const toneOf = (g) => g >= NOISE ? "up" : g <= -NOISE ? "down" : "flat";
  // The verdict sentence, from the same thresholds as the grouping, naming
  // the measure that moved.
  const say = (gi, up, down, flat) => {
    const g = typeof gi === "number" ? gi : gi.g;
    if (gi && gi.mixed) return `Mixed: ${gi.sameI.label} ${gi.sameI.g > 0 ? "better" : "worse"} the same day, ${gi.nextI.label} ${gi.nextI.g > 0 ? "better" : "worse"} the next day. Too tangled to call either way yet.`;
    if (gi && gi.split) return `Mixed: ${pair(gi.split.up)}, but ${pair(gi.split.down)}. Which matters more is your call.`;
    if (Math.abs(g) < NOISE) return flat;
    const which = typeof gi === "object" && gi.label ? `Biggest gap is ${gi.label}: ${gi.va.toFixed(1)} vs ${gi.vb.toFixed(1)}. ` : "";
    return (Math.abs(g) < CLEAR ? "A small difference, worth watching rather than acting on. " : "") + which + (g > 0 ? up : down);
  };
  // The same comparison laid out for the card on screen: a table with the
  // side being compared against first, then one plain sentence. `body` says
  // it all in words, for reports. Every table lists the same ratings in the
  // same order, and the row the card was judged on stands out.
  const row = (label, b, a, g, { word, sub = "", pct = false, top = false }) => ({ label, sub, b, a, pct, top, word, g });
  // Shares of days: a gap too small to call, but too big to call the same.
  const small = (d) => (Math.abs(d) < 0.05 ? "about same" : "small gap");
  const table = (A, B, cols, { tab = "", gi, skip } = {}) => {
    const led = gi && Math.abs(gi.g) >= NOISE ? gi.label.toLowerCase() : "", is = (l) => l.toLowerCase() === led;
    const how = (g) => (g > 0 ? "better" : "worse");
    const core = CORE_MEASURES.filter((m) => m.key !== skip).map((m) => {
      const a = mean(m.key)(A), b = mean(m.key)(B); if (a == null || b == null) return null;
      const g = m.higherBetter ? a - b : b - a;
      return row(m.label, b, a, g, { top: is(m.label), word: Math.abs(g) >= NOISE ? how(g) : "about same" });
    }).filter(Boolean);
    const mine = ownGap(A, B).map((x) => row(x.label, x.vb, x.va, x.g, { top: is(x.label), word: x.real ? how(x.g) : Math.abs(x.g) >= NOISE ? "maybe chance" : "about same" }));
    const fa = flareRate(A), fb = flareRate(B);
    return { tab, cols, days: [B.length, A.length], rows: [...core, row("Flare days", fb, fa, fb - fa, { pct: true, word: Math.abs(fa - fb) > 0.15 ? how(fb - fa) : small(fa - fb) }), ...mine] };
  };
  const sameNext = (gi, [a, b], [na, nb], cols) => [table(a, b, cols, { tab: "Same day", gi: gi.sameI }), gi.nextI && table(na, nb, cols, { tab: "Next day", gi: gi.nextI })];
  const headOf = (gi) => gi.mixed ? "Mixed: the same day and the next disagree" : gi.split ? "Mixed: some better, some worse" : Math.abs(gi.g) < NOISE ? "No clear difference" : `${gi.g > 0 ? "Better" : "Worse"}: ${gi.label}${Math.abs(gi.g) < CLEAR ? " (small)" : ""}`;
  const plainOf = (gi, up, down, flat) => gi.mixed ? "Too tangled to call either way yet." : gi.split ? "Which matters more is your call." : Math.abs(gi.g) < NOISE ? flat : (Math.abs(gi.g) < CLEAR ? "Worth watching rather than acting on. " : "") + (gi.g > 0 ? up : down);
  const view = (gi, v, tables, { at, headline, text, lead = "", notes = "" } = {}) => ({ headline: headline ?? headOf(gi), text: text ?? plainOf(gi, ...v), lead, notes, tables: tables.filter(Boolean), at: at ?? (gi.nextI && Math.abs(gi.nextI.g) > Math.abs(gi.sameI.g) ? 1 : 0) });
  const spanOf = (arr) => arr.length ? Math.round((new Date(arr[arr.length - 1].date) - new Date(arr[0].date)) / 864e5) + 1 : 0;
  const inRange = (s, e) => E.filter((x) => x.date >= s && x.date <= e);
  // `gi` is the gap the card was judged on. Its own day count wins, so a
  // measure rated on only some of the days isn't credited with all of them.
  const card = ({ gi, ...c }) => out.push(gi ? { ...c, n: gi.n != null ? Math.min(c.n, gi.n) : c.n, mixed: !!(c.mixed || gi.split), tone: gi.split ? "flat" : c.tone } : c);

  if (n === 0) { card({ kind: "waiting", tone: "flat", title: "Nothing to read yet", body: "Insights appear once there's data. The first two weeks are baseline — the goal is to see what a normal week looks like before changing anything." }); return out; }
  if (n < 7) card({ kind: "waiting", tone: "flat", title: `${n} day${n > 1 ? "s" : ""} logged`, body: "Too early to draw anything. A week of entries gives a rough baseline; two weeks is when patterns start to be worth looking at." });

  // ---- What they've chosen to rate -------------------------------------------
  // How much there is to go on. The comparisons themselves are in every card.
  ownMeasures(data).forEach((m) => {
    const v = rated(m.key, E), orphan = data.entries.filter((e) => !logged(e) && ratingOf(e, m.key) != null).length;
    const extra = orphan ? ` ${orphan} more rated day${orphan === 1 ? " has" : "s have"} no energy rating, so ${orphan === 1 ? "it isn't" : "they aren't"} compared yet.` : "";
    const head = `Rated on ${v.length} of ${n} logged days${v.length ? `, averaging ${(v.reduce((s, x) => s + x, 0) / v.length).toFixed(1)}` : ""} (${m.higherBetter ? "higher" : "lower"} is better).`;
    card(v.length < 5 ? { kind: "waiting", tone: "flat", title: `Tracking: ${m.label}`, body: `${head} Comparisons need at least five rated days on each side.${extra}` }
      : { kind: "info", tone: "flat", title: `Tracking: ${m.label}`, body: `${head} It's compared alongside your other ratings wherever there are enough rated days on both sides.${extra}` });
  });

  // ---- Long-run and recent trends -------------------------------------------
  {
    const t = T;
    const last30 = inRange(addDays(t, -29), t), prev30 = inRange(addDays(t, -59), addDays(t, -30));
    if (last30.length >= 14 && prev30.length >= 14) {
      const gi = gapInfo(last30, prev30), g = gi.g;
      const v = ["The month-scale direction is better. That's the trend that matters most — single weeks bounce around.", "The month-scale direction is worse. Look at what changed around the turn — a new test, a season, a stressor.", "Holding steady across two months. A stable baseline is what makes a test readable."];
      card({ kind: "compare", gi, effect: g, n: Math.min(last30.length, prev30.length), span: 60, tone: toneOf(g), title: "Last 30 days vs the 30 before",
        view: view(gi, v, [table(last30, prev30, ["30 before", "Last 30"], { gi })]),
        body: `Energy ${avg(last30).toFixed(1)} vs ${avg(prev30).toFixed(1)}.${infTxt(last30, prev30)} Flare days ${Math.round(flareRate(last30) * 100)}% vs ${Math.round(flareRate(prev30) * 100)}%. ${say(gi, ...v)}` });
    }
  }
  if (n >= 14) {
    const last = E.slice(-7), prev = E.slice(-14, -7);
    const gi = gapInfo(last, prev), g = gi.g;
    const v = ["Better. Check the notes from this week for what might explain it.", "Lower. Look at what was different — the notes column is where the answer usually is.", "About the same — a stable baseline, which is what you want before testing something."];
    card({ kind: "compare", gi, effect: g, n: 7, span: spanOf(E.slice(-14)), tone: toneOf(g), title: "This week vs last week",
      view: view(gi, v, [table(last, prev, ["Last week", "This week"], { gi })]),
      body: `Average energy ${avg(last).toFixed(1)} vs ${avg(prev).toFixed(1)}. Flare days: ${last.filter((e) => e.flare).length} vs ${prev.filter((e) => e.flare).length}.${infTxt(last, prev)} ${say(gi, ...v)}` });
  }

  // ---- Mental clarity ---------------------------------------------------------
  // What comes the day before foggy days vs clear ones. These are percentages
  // of days, not rating points, so a 40-point gap in how often something
  // happens is treated as a clear gap and 25 points as a small one.
  {
    const C = E.filter((e) => e.clarity != null);
    if (C.length >= 10) {
      const foggy = C.filter((e) => e.clarity <= 4), clear = C.filter((e) => e.clarity >= 7);
      const pct = (arr, f) => arr.length ? Math.round(100 * arr.filter(f).length / arr.length) : null;
      let body = `${foggy.length} foggy day${foggy.length === 1 ? "" : "s"} (4 or below) out of ${C.length} rated.`;
      let effect = 0, nn = Math.min(foggy.length, clear.length), tone = "flat", seen;
      if (foggy.length >= 3 && clear.length >= 3) {
        const dE = avg(foggy) - avg(clear);
        body += ` Energy on foggy days averages ${avg(foggy).toFixed(1)} vs ${avg(clear).toFixed(1)} on clear days${Math.abs(dE) < CLEAR ? " — clarity and energy are moving separately, which is worth knowing." : " — they move together."}`;
        const rows = [row("Energy", avg(clear), avg(foggy), dE, { word: Math.abs(dE) < NOISE ? "about same" : dE > 0 ? "better" : "worse" })];
        const together = Math.abs(dE) < CLEAR ? "Clarity and energy are moving separately, which is worth knowing." : "Clarity and energy move together.";
        const fb = prevDays(foggy), cb = prevDays(clear);
        seen = { at: 0, headline: "Foggy days vs clear days", lead: `${foggy.length} foggy (4 or below) and ${clear.length} clear (7 or above) out of ${C.length} rated.`, tables: [{ cols: ["Clear", "Foggy"], days: [clear.length, foggy.length], rows }], text: together };
        nn = Math.min(fb.length, cb.length);
        if (nn >= 3) {
          const bits = [];
          let maxGap = 0;
          const check = (a, b, text, label) => { if (a == null || b == null) return; const d = Math.abs(a - b); rows.push(row(label, b / 100, a / 100, 0, { sub: "the day before", pct: true, top: d >= 25 && d > maxGap, word: d >= 25 ? (a > b ? "more often" : "less often") : small(d / 100) })); if (d >= 25) { bits.push(text(a, b)); maxGap = Math.max(maxGap, d); } };
          check(pct(fb, (e) => e.activity === "hard" || e.activity === "moderate"), pct(cb, (e) => e.activity === "hard" || e.activity === "moderate"), (a, b) => `moderate or hard activity the day before ${a}% of foggy days vs ${b}% of clear ones`, "Active day");
          const fp = fb.filter(hadPlan), cp = cb.filter(hadPlan), planned = fp.length >= 3 && cp.length >= 3;
          if (planned) check(pct(fp, (e) => (e.extras || []).length > 0), pct(cp, (e) => (e.extras || []).length > 0), (a, b) => `unplanned food the day before ${a}% vs ${b}%`, "Unplanned food");
          check(pct(fb.filter((e) => e.stress != null), (e) => e.stress >= 7), pct(cb.filter((e) => e.stress != null), (e) => e.stress >= 7), (a, b) => `high stress (7+) the day before ${a}% vs ${b}%`, "High stress");
          effect = maxGap >= 40 ? -CLEAR : maxGap >= 25 ? -NOISE : 0;
          tone = bits.length ? "down" : "flat";
          const lead = rows.filter((x) => x.top).pop(); rows.forEach((x) => { x.top = x === lead; });
          seen.headline = bits.length ? "The day before looks different" : "Nothing separates them so far";
          seen.text = `${bits.length ? "" : `Nothing in the day before (activity, ${planned ? "unplanned food, " : ""}stress) stands out. `}${together}`;
          body += bits.length ? ` The day before matters: ${bits.join("; ")}.` : ` Nothing in the day before (activity, ${planned ? "unplanned food, " : ""}stress) separates foggy days from clear ones so far.`;
        }
      } else if (foggy.length < 3) body += " Not enough foggy days to compare against — which is good news.";
      card({ kind: foggy.length >= 3 && clear.length >= 3 ? "compare" : "waiting", effect, n: nn, tone, title: "Mental clarity", body, view: seen });
    }
  }

  // ---- Stress -----------------------------------------------------------------
  {
    const S = E.filter((e) => e.stress != null);
    if (S.length >= 10) {
      const hi = S.filter((e) => e.stress >= 7), lo = S.filter((e) => e.stress <= 3);
      let body = `${hi.length} high-stress day${hi.length === 1 ? "" : "s"} (7 or above) and ${lo.length} calm ones (3 or below) out of ${S.length} rated.`;
      if (hi.length >= 3 && lo.length >= 3) {
        const sameDay = infTxt(hi, lo).replace(/ Stress [\d.]+ vs [\d.]+\./, "");
        body += ` Same day: energy ${avg(hi).toFixed(1)} vs ${avg(lo).toFixed(1)}.${sameDay}`;
        const ha = nextDays(hi), la = nextDays(lo);
        if (ha.length >= 3 && la.length >= 3) {
          const fh = flareRate(ha), fl = flareRate(la);
          const gi = gapInfo(ha, la), g = gi.g;
          body += ` The day after: energy ${avg(ha).toFixed(1)} vs ${avg(la).toFixed(1)}, flares ${Math.round(fh * 100)}% vs ${Math.round(fl * 100)}%. `;
          body += (fh - fl > 0.2) ? "Stress is showing up as next-day flares — a lever worth knowing about, even if it isn't an easy one." : say(gi, "High-stress days don't seem to cost you the next day.", "High-stress days cost you the next day too.", "No clear next-day cost so far.");
          const costs = fh - fl > 0.2, cols = ["Calm", "Stressed"];
          card({ view: view(gi, ["High-stress days don't seem to cost you the next day.", "High-stress days cost you the next day too.", "No clear next-day cost so far."], [table(hi, lo, cols, { tab: "Same day", skip: "stress" }), table(ha, la, cols, { tab: "Next day", gi })],
            { at: 1, lead: `${hi.length} high-stress days (7 or above) and ${lo.length} calm ones (3 or below) out of ${S.length} rated.`, ...(costs && { headline: "More flares the next day", text: "Stress is showing up as next-day flares. Worth knowing, even if it isn't an easy one to change." }) }),
            kind: "compare", gi, effect: fh - fl > 0.2 ? -Math.max(Math.abs(g), CLEAR) : g, n: Math.min(ha.length, la.length), tone: fh - fl > 0.2 ? "down" : toneOf(g), title: "Stress", body });
        } else card({ kind: "waiting", tone: "flat", title: "Stress", body: body + " Not enough next days logged to compare yet." });
      } else card({ kind: "waiting", tone: "flat", title: "Stress", body: body + " Not enough of both kinds of day to compare yet." });
    }
  }

  // ---- Each tested intervention -------------------------------------------------
  data.interventions.filter((i) => i.start && ["testing", "established", "discontinued"].includes(i.status)).forEach((i) => {
    const start = testStart(data, i);
    const end = i.end || T;
    const inside = inRange(start, end);
    const before = inRange(addDays(start, -14), addDays(start, -1));
    if (inside.length < 5) return card({ kind: "waiting", tone: "flat", title: i.name, body: `${inside.length} day${inside.length === 1 ? "" : "s"} of data inside this window. Five is the minimum before comparing; ten to fourteen is better.` });
    if (before.length < 5) return card({ kind: "waiting", tone: "flat", title: i.name, body: `${inside.length} days logged during, but fewer than 5 days logged before it started — no baseline to compare against. The comparison would be meaningless.` });
    const gi = gapInfo(inside, before), g = gi.g;
    const fd = flareRate(inside) - flareRate(before);
    const v = ["A real-looking difference — worth keeping, but one window isn't proof.", isMed(i) ? `Worse than before. ${ASK}` : "Worse than before. If nothing else changed, that's a signal to stop and see if it recovers.", "No clear difference. That's a valid result — this one probably isn't doing much either way."];
    card({ kind: "compare", gi, effect: g, n: Math.min(inside.length, before.length), span: spanOf(inside), tone: toneOf(g), title: `${i.name} (${inside.length} days)`,
      view: view(gi, v, [table(inside, before, ["Before", "During"], { gi })], { lead: "Before is the two weeks before it started.", notes: Math.abs(fd) > 0.15 ? `${fd < 0 ? "Fewer" : "More"} flare days, which matters more than any single average.` : "" }),
      body: `Energy averaged ${avg(inside).toFixed(1)} during vs ${avg(before).toFixed(1)} in the two weeks before.${infTxt(inside, before)} Flare days: ${Math.round(flareRate(inside) * 100)}% vs ${Math.round(flareRate(before) * 100)}%${Math.abs(fd) > 0.15 ? (fd < 0 ? " — fewer, which matters more than any single average." : " — more, which matters more than any single average.") : "."} ${say(gi, ...v)}` });
  });

  // ---- Food and drink tests (windows come from the change log) ---------------------
  testWindows(data).forEach((w) => {
    const inside = inRange(w.from, w.to), before = inRange(addDays(w.from, -14), addDays(w.from, -1));
    const title = `${w.name} (${w.kind} test${w.result === "ongoing" ? ", ongoing" : ""})`;
    if (inside.length < 3) return card({ kind: "waiting", tone: "flat", title, body: `${inside.length} day${inside.length === 1 ? "" : "s"} logged during this test. Three or four days of eating or drinking it is the minimum before comparing.` });
    if (before.length < 5) return card({ kind: "waiting", tone: "flat", title, body: `Fewer than 5 days logged in the two weeks before this test started — no baseline to compare against.` });
    const gi = gapInfo(inside, before), g = gi.g;
    const nxt = nextDays(inside.slice(-1));
    const v = ["No sign it's costing you.", "Looks like it may not suit you.", "No clear difference while testing it."];
    card({ kind: "compare", gi, effect: g, n: Math.min(inside.length, before.length), tone: toneOf(g), title,
      view: view(gi, v, [table(inside, before, ["Before", "During"], { gi })], { lead: "Before is the two weeks before the test.", notes: w.result !== "ongoing" ? `You marked it ${w.result}.` : "" }),
      body: `${inside.length} days during vs the two weeks before: energy ${avg(inside).toFixed(1)} vs ${avg(before).toFixed(1)}.${infTxt(inside, before)} Flare days ${Math.round(flareRate(inside) * 100)}% vs ${Math.round(flareRate(before) * 100)}%.${w.result !== "ongoing" ? ` You marked it ${w.result}.` : ""} ${say(gi, ...v)}` });
  });

  // ---- Every start, stop and dose change, not just tests ---------------------------
  // A new medication or activity at baseline changes things too, so it gets
  // judged the same way a test does. Things can take about a week to settle
  // after a change, so the verdict compares weeks 2-3 after with the two
  // weeks before, and the first week is shown on its own as the settling
  // period. Anything else that changed from two weeks before to three weeks
  // after is named, and marks the result mixed: two changes at once can't be
  // told apart, which is the whole reason for testing one thing at a time.
  {
    const all = changesOf(data);
    all.forEach((ch) => {
      const items = ch.items.filter((x) => !(x.verb === "Started" && x.test));   // test windows have their own card
      if (!items.length) return;
      const before = inRange(addDays(ch.date, -14), addDays(ch.date, -1));
      const first = inRange(ch.date, addDays(ch.date, 6));
      const settled = inRange(addDays(ch.date, 7), addDays(ch.date, 20));
      if (before.length < 5) return;   // started before you were logging: no baseline, nothing honest to say
      const what = items.map((x) => `${x.verb.toLowerCase()} ${x.name}`).join(", ");
      const title = items.length === 1 ? `${items[0].verb} ${items[0].name}` : `Changes on ${new Date(ch.date + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
      const others = all.filter((o) => o.date !== ch.date && o.date >= addDays(ch.date, -14) && o.date <= addDays(ch.date, 20)).flatMap((o) => o.items.map((x) => `${x.verb.toLowerCase()} ${x.name}`));
      const tangled = items.length > 1 || others.length > 0;
      const why = items.filter((x) => x.reason).map((x) => items.length > 1 ? `${x.name}: ${x.reason}` : x.reason);
      const note = (why.length ? ` Reason given: ${why.join("; ")}.` : "") + (items.length > 1 ? ` These happened on the same day (${what}), so their effects can't be separated.` : "") + (others.length ? ` Also between two weeks before and three weeks after: ${others.join(", ")} — so this can't be read on its own.` : "");
      const firstTxt = first.length >= 4 ? `First week after (settling): energy ${avg(first).toFixed(1)} vs ${avg(before).toFixed(1)} in the two weeks before.${infTxt(first, before)}` : "";
      if (settled.length < 5) return card({ kind: "waiting", tone: "flat", title,
        view: first.length >= 4 ? { headline: "Still settling", at: 0, lead: "Before is the two weeks before the change.", tables: [table(first, before, ["Before", "First week"])], text: `Changes can take about a week to settle, so the verdict waits for weeks 2–3 after (${settled.length} of the 5 days needed are logged so far).`, notes: note.trim() } : undefined,
        body: `${firstTxt ? firstTxt + " " : `${first.length} day${first.length === 1 ? "" : "s"} logged in the first week. `}Changes can take about a week to settle, so the verdict waits for weeks 2–3 after (${settled.length} of the 5 days needed are logged so far).${note}` });
      const gi = gapInfo(settled, before), g = gi.g;
      const gF = first.length >= 4 ? gapInfo(first, before) : null;
      const turned = gF && Math.abs(gF.g) >= NOISE && Math.abs(g) >= NOISE && Math.sign(gF.g) !== Math.sign(g);
      const v = ["Things improved once it settled.", "Things got worse, even after the first week.", "No clear difference once it settled."];
      card({ kind: "compare", gi, mixed: tangled, effect: g, n: Math.min(before.length, settled.length), span: 35, tone: tangled ? "flat" : toneOf(g), title,
        view: view(gi, v, [table(settled, before, ["Before", "After"], { tab: "Weeks 2–3 after", gi }), gF && table(first, before, ["Before", "After"], { tab: "First week", gi: gF })], { headline: tangled ? "Can't be read on its own" : undefined, lead: "Before is the two weeks before the change.", notes: ((turned ? "The first week went the other way before things settled." : "") + note).trim() }),
        body: `Weeks 2–3 after vs the two weeks before: energy ${avg(settled).toFixed(1)} vs ${avg(before).toFixed(1)}.${infTxt(settled, before)} Flare days ${Math.round(flareRate(settled) * 100)}% vs ${Math.round(flareRate(before) * 100)}%.${firstTxt ? ` ${firstTxt}${turned ? " The first week went the other way before things settled." : ""}` : ""}${note} ${say(gi, ...v)}` });
    });
  }

  // ---- Day of week ------------------------------------------------------------------
  // Some weekday always comes out best and another worst, so this only speaks
  // up when one really differs from the rest of the week. See delayed.js.
  if (n >= 21) {
    const wd = weekdayPattern(E, [...CORE_MEASURES, ...own]), [t, ...rest] = wd.found, split = rest.some((o) => Math.sign(o.g) !== Math.sign(t.g));
    if (t) card({ kind: "compare", effect: t.g, n: Math.min(t.na, t.nb), mixed: split, tone: split ? "flat" : toneOf(t.g), title: `Day-of-week pattern: ${t.name}`,
      view: { headline: split ? "Mixed: some better, some worse" : `${t.g > 0 ? "Better" : "Worse"}: ${t.m.label.toLowerCase()}`, at: 0,
        tables: [{ cols: ["Other days", rest.slice(0, 4).every((o) => o.name === t.name) ? t.name : "That day"], days: [t.nb, t.na], rows: [t, ...rest.slice(0, 4)].map((o, k) => row(o.m.label, o.vb, o.va, o.g, { top: !k, word: o.g > 0 ? "better" : "worse", sub: o.name === t.name ? "" : o.name })) }],
        text: "Something in the weekly rhythm may be behind it: work, physical labor, or what you eat on or just before those days.", fine: `It cleared a deliberately high bar: it allows for the ${wd.looks} weekday comparisons made, and for ratings running in streaks. Still a pattern, not proof.` },
      body: `${t.m.label} averages ${t.va.toFixed(1)} on ${t.name} (${t.na} days), vs ${t.vb.toFixed(1)} on other days (${t.nb} days).${rest.length ? ` Also: ${rest.slice(0, 4).map((o) => `${o.m.label} ${o.va.toFixed(1)} vs ${o.vb.toFixed(1)} on ${o.name}`).join("; ")}.` : ""} Something in the weekly rhythm may be behind it: work, physical labor, or what you eat on or just before those days. It cleared a deliberately high bar: it allows for the ${wd.looks} weekday comparisons made, and for ratings running in streaks. Still a pattern, not proof.` });
    else if (wd.looks) card({ kind: "info", tone: "flat", title: "Day-of-week pattern", body: "No day of the week stands out from the rest beyond what chance alone could produce. Some day always comes out highest and another lowest, so only a steady difference gets mentioned here." });
  }

  // ---- Activity -> next day ------------------------------------------------------------
  if (n >= 14) {
    const after = (lvl) => nextDays(E.filter((e) => e.activity === lvl));
    const hard = after("hard"), mod = after("moderate"), rest = [...after("rest"), ...after("light")];
    if (hard.length >= 3 && rest.length >= 3) {
      const gi = gapInfo(hard, rest), g = gi.g;
      const v = ["Hard days seem to help rather than cost you. Worth trusting, carefully.", "That's a post-exertion pattern. The useful question isn't whether to stop — it's where the ceiling is. Moderate days are the place to look.", "No clear next-day cost from hard activity."];
      card({ kind: "compare", gi, effect: g, n: Math.min(hard.length, rest.length), tone: toneOf(g), title: "Day after hard activity",
        view: view(gi, v, [table(hard, rest, ["After easy", "After hard"], { gi })], { lead: "How the next day goes after a hard day, compared with a rest or light one.", notes: mod.length >= 3 ? `After moderate days, energy averages ${avg(mod).toFixed(1)}.` : "" }),
        body: `Energy averages ${avg(hard).toFixed(1)} the day after a hard day, vs ${avg(rest).toFixed(1)} after rest or light days${mod.length >= 3 ? `, ${avg(mod).toFixed(1)} after moderate` : ""}.${infTxt(hard, rest)} ${say(gi, ...v)}` });
    }
  }

  // ---- Regimen (supplements and medications) -----------------------------------------
  const withReg = E.map((e) => ({ e, a: adherence(data, e, e.date) })).filter((x) => x.a);
  if (withReg.length >= 7) {
    const last14 = withReg.slice(-14);
    const pct = Math.round(100 * last14.reduce((s, x) => s + x.a.taken, 0) / last14.reduce((s, x) => s + x.a.due, 0));
    const full = withReg.filter((x) => x.a.taken === x.a.due).map((x) => x.e);
    const missed = withReg.filter((x) => x.a.taken < x.a.due).map((x) => x.e);
    const head = `${pct}% of doses taken over the last ${last14.length} logged days.`;
    if (full.length >= 4 && missed.length >= 4) {
      const gi = gapInfo(full, missed), g = gi.g;
      const v = ["The regimen is doing something — or the days you miss it are already bad days. Notes will tell you which.", `Days you miss things are actually better. Worth asking whether something in the stack is costing you.${data.interventions.some((i) => isMed(i) && !i.end) ? " Don't stop or change a medication on your own: ask whoever prescribes it." : ""}`, "No visible difference between full and partial days."];
      card({ kind: "compare", gi, effect: g, n: Math.min(full.length, missed.length), tone: toneOf(g), title: "Regimen",
        view: view(gi, v, [table(full, missed, ["Missed some", "Took all"], { gi })], { lead: head }),
        body: `${head} Full-regimen days average ${avg(full).toFixed(1)} energy vs ${avg(missed).toFixed(1)} on days something was missed.${infTxt(full, missed)} ${say(gi, ...v)}` });
    } else card({ kind: "info", tone: "flat", title: "Regimen", body: `${head}${missed.length < 4 ? " Not enough missed days to compare — which is fine, that's consistency." : ""}` });

    data.interventions.filter((i) => !usesStatus(i)).forEach((i) => {
      const days = E.filter((e) => i.start && i.start <= e.date && (!i.end || i.end >= e.date) && scheduledOn(i, e.date));
      const took = days.filter((e) => e.taken?.includes(i.id)), skip = days.filter((e) => !e.taken?.includes(i.id));
      if (took.length < 4 || skip.length < 3) return;
      const ta = nextDays(took), sa = nextDays(skip);
      const gi = pickGap(gapInfo(took, skip), ta.length >= 3 && sa.length >= 3 ? gapInfo(ta, sa) : null), g = gi.g, next = gi.nextI;
      const v = ["Missing it seems to cost you.", isMed(i) ? `Days without it went better. ${ASK}` : "You do better without it. That's worth a deliberate test — switch it off for two weeks and watch.", "Missing it doesn't seem to move anything."];
      card({ kind: "compare", gi, mixed: gi.mixed, effect: g, n: Math.min(took.length, skip.length), tone: toneOf(g), title: `${i.name} — taken vs missed`,
        view: view(gi, v, sameNext(gi, [took, skip], [ta, sa], ["Missed", "Taken"]), { lead: `Missed ${skip.length} of ${days.length} days.` }),
        body: `Missed ${skip.length} of ${days.length} days. Energy ${avg(took).toFixed(1)} on days taken vs ${avg(skip).toFixed(1)} on days missed${next != null ? `; the following day ${avg(ta).toFixed(1)} vs ${avg(sa).toFixed(1)}` : ""}.${infTxt(took, skip)} ${say(gi, ...v)}` });
    });
  }

  // ---- More than the usual dose vs the usual dose ------------------------------------------
  // Days something was taken above its dose at the time, against days it was
  // taken as usual. Missed days aren't on either side. You may take more on
  // bad days, so the next day is checked too, the same as taken vs missed.
  {
    const off = Object.fromEntries(E.map((e) => [e.date, offPlanDoses(data, e)]));
    data.interventions.filter((i) => !isActivity(i)).forEach((i) => {
      const took = E.filter((e) => (e.doses || {})[i.id] != null);
      const more = took.filter((e) => off[e.date].some((x) => x.id === i.id && x.more));
      const usual = took.filter((e) => !off[e.date].some((x) => x.id === i.id));
      if (more.length < 4 || usual.length < 4) return;
      const ma = nextDays(more), ua = nextDays(usual);
      const gi = pickGap(gapInfo(more, usual), ma.length >= 3 && ua.length >= 3 ? gapInfo(ma, ua) : null), g = gi.g, next = gi.nextI;
      const v = [isMed(i) ? `Days with more went better. ${ASK}` : "Days with more went better.", "Days with more went worse — or you take more on days that are already bad. The why notes on those days can tell you which.", "Taking more doesn't seem to move anything."];
      card({ kind: "compare", gi, mixed: gi.mixed, effect: g, n: Math.min(more.length, usual.length), tone: toneOf(g), title: `${i.name} — more than usual vs usual dose`,
        view: view(gi, v, sameNext(gi, [more, usual], [ma, ua], ["Usual", "More"])),
        body: `More than usual on ${more.length} days, the usual dose on ${usual.length}. Energy ${avg(more).toFixed(1)} vs ${avg(usual).toFixed(1)}${next != null ? `; the following day ${avg(ma).toFixed(1)} vs ${avg(ua).toFixed(1)}` : ""}.${infTxt(more, usual)} ${say(gi, ...v)}` });
    });
  }

  // ---- Activities and treatments: done vs skipped ---------------------------------------
  // Skipping is data, not failure. Days left blank are excluded: no answer
  // isn't the same as a skip.
  data.interventions.filter(usesStatus).forEach((i) => {
    const sched = E.filter((e) => i.start && i.start <= e.date && (!i.end || i.end >= e.date) && scheduledOn(i, e.date));
    const days = sched.filter((e) => (e.activityStatus || {})[i.id]);
    if (days.length < 7) return;
    const st = (e) => e.activityStatus[i.id];
    const did = days.filter((e) => st(e) === "done" || st(e) === "modified"), skip = days.filter((e) => st(e) === "skipped");
    const blank = sched.length - days.length;
    const head = `Done ${did.length}, skipped ${skip.length} of ${days.length} answered days${blank ? ` (${blank} scheduled day${blank === 1 ? "" : "s"} left blank — not counted either way)` : ""}.`;
    if (did.length >= 4 && skip.length >= 3) {
      const da = nextDays(did), sa = nextDays(skip);
      if (da.length >= 3 && sa.length >= 3) {
        const gi = gapInfo(da, sa), g = gi.g;
        const v = ["Doing it seems to help the next day.", "It seems to cost you the next day. Worth trying a smaller version.", "No clear next-day difference."];
        return card({ kind: "compare", gi, effect: g, n: Math.min(da.length, sa.length), tone: toneOf(g), title: `${i.name} — done vs skipped`,
          view: view(gi, v, [table(did, skip, ["Skipped", "Done"], { tab: "Same day" }), table(da, sa, ["Skipped", "Done"], { tab: "Next day", gi })], { at: 1, lead: head, notes: "The next day is the fairer test: you likely skip on low days, so the same day mostly shows how you felt going in." }),
          body: `${head} Same day: energy ${avg(did).toFixed(1)} vs ${avg(skip).toFixed(1)} — but you likely skip on low days, so the same-day number mostly shows how you felt going in. The day after is the fairer test: energy ${avg(da).toFixed(1)} vs ${avg(sa).toFixed(1)}.${infTxt(da, sa)} ${say(gi, ...v)}` });
      }
    }
    card({ kind: "waiting", tone: "flat", title: `${i.name} — done vs skipped`, body: `${head} Not enough of both to compare yet — this fills in as you go.` });
  });

  // ---- With vs without: one-offs ---------------------------------------------------------
  // One card per item so each lands in its own group. Foods and drinks aren't
  // here: people log dozens, and a card each would mostly be chance. They're
  // compared further down, where only a real pattern gets a card.
  const withWithout = (label, by, min, note) => Object.entries(by).forEach(([k, set]) => {
    const withX = E.filter((e) => set.has(e.date)), without = E.filter((e) => !set.has(e.date));
    if (withX.length < min || without.length < 4) return;
    const wa = nextDays(withX), oa = nextDays(without);
    const gi = pickGap(gapInfo(withX, without), wa.length >= 3 && oa.length >= 3 ? gapInfo(wa, oa) : null), g = gi.g, next = gi.nextI;
    const v = ["Looks better with it.", "Looks worse with it.", "No clear difference."];
    card({ kind: "compare", gi, mixed: gi.mixed, effect: g, n: Math.min(withX.length, without.length), tone: gi.mixed ? "flat" : toneOf(g), title: `${label}: ${k}`,
      view: view(gi, v, sameNext(gi, [withX, without], [wa, oa], ["Without", "With"]), { notes: note }),
      body: `${withX.length} days with it. Energy ${avg(withX).toFixed(1)} vs ${avg(without).toFixed(1)} without${next != null ? `; the next day ${avg(wa).toFixed(1)} vs ${avg(oa).toFixed(1)}` : ""}.${infTxt(withX, without)} ${say(gi, ...v)}${note ? " " + note : ""}` });
  });
  const collect = (pick) => { const by = {}; E.forEach((e) => (pick(e) || []).forEach((x) => { const k = x.trim().toLowerCase(); if (k) (by[k] ||= new Set()).add(e.date); })); return by; };
  withWithout("Outside the routine", collect((e) => (e.routineExtras || []).map((x) => x.name)), 3, "Something taken only on bad days will look worse here for that reason alone — check the notes before reading it as cause.");
  // Activities logged with + Add instead of from the Index (the gym on a
  // day it wasn't planned). Each name gets its own comparison.
  withWithout("One-off activity", collect((e) => (e.extraWorkouts || []).map((x) => x.workout)), 3, "With activity, the next day is usually the fairer test.");

  // ---- Symptoms ------------------------------------------------------------------------------
  // How often each one comes up, and what the person linked it to. The links
  // are their own guesses and are reported as that, never as a finding.
  {
    const by = {};
    E.forEach((e) => (e.symptoms || []).forEach((x) => {
      const k = x.name.trim().toLowerCase(); if (!k) return;
      const s = (by[k] ||= { name: x.name.trim(), days: new Set(), links: {} });
      s.days.add(e.date);
      (x.triggers || []).forEach((t) => { const lk = `${t.name}${t.day === -1 ? " the day before" : ""}`; s.links[lk] = (s.links[lk] || 0) + 1; });
    }));
    const last30 = E.slice(-30).map((e) => e.date);
    Object.values(by).filter((s) => s.days.size >= 2).sort((a, b) => b.days.size - a.days.size).forEach((s) => {
      const recent = last30.filter((d) => s.days.has(d)).length;
      const links = Object.entries(s.links).sort((a, b) => b[1] - a[1]).slice(0, 5);
      card({ kind: "info", tone: "flat", title: `Symptom: ${s.name}`,
        body: `${s.days.size} of your ${n} rated days${last30.length >= 14 ? `, ${recent} in the last ${last30.length}` : ""}. ${links.length ? `You linked it to ${links.map(([k, c]) => `${k} (${c})`).join(", ")}. Those are your own guesses, not something the numbers have shown.` : "No causes linked yet. Tapping \"Anything set it off?\" when it happens builds this up."}` });
    });
  }

  // ---- Bowel movements -----------------------------------------------------------------------
  {
    const days = data.entries.filter((e) => (e.bowel || []).length || e.bowelNone);
    if (days.length >= 7) {
      const all = days.flatMap((e) => e.bowel || []);
      const hard = days.filter((e) => (e.bowel || []).some((b) => bristolGroup(b.type) === "hard")).length;
      const loose = days.filter((e) => (e.bowel || []).some((b) => bristolGroup(b.type) === "loose")).length;
      const fine = days.filter((e) => (e.bowel || []).some((b) => bristolGroup(b.type) === "typical")).length;
      const none = days.filter((e) => !(e.bowel || []).length).length;
      card({ kind: "info", tone: "flat", title: "Bowel movements",
        body: `${(all.length / days.length).toFixed(1)} a day on average over ${days.length} logged days${none ? `, including ${none} day${none === 1 ? "" : "s"} with none` : ""}. Healthy (types 3–4) on ${fine} day${fine === 1 ? "" : "s"}, hard (1–2) on ${hard} day${hard === 1 ? "" : "s"}, loose (5–7) on ${loose}.` });
    }
  }

  // ---- Effects that show up days later, and what comes before symptoms -------------
  // See delayed.js for why the bar is high. Only what clears it gets a card;
  // one note says what was checked, so the page never fills with maybes.
  if (n >= 21) {
    const expo = exposuresOf(data, E);
    const nu = nutrition ? nutrientEffects(data, E, [...CORE_MEASURES, ...own], nutrition) : null;
    const dl = delayedEffects(data, E, [...CORE_MEASURES, ...own], expo, !!nu?.looks);
    const sl = symptomLeads(E, expo);
    const bar = (looks, what) => `It cleared a deliberately high bar: it allows for the ${looks} ${what} checked alongside it, and for ${what === "comparisons" ? "ratings" : "symptoms"} running in streaks.`;
    dl.found.forEach(({ top: t, others, split }) => {
      const it = t.x.label, flag = t.x.family === "food" && data.foods.some((fd) => fd.status === "not tolerated" && fd.name.trim() && it.toLowerCase().includes(fd.name.trim().toLowerCase()));
      const sides = !t.w.near ? null : t.w.lo ? [`the day after you had ${it}`, "the day after you didn't"] : [`on days you had ${it}`, "on days you didn't"];
      const also = others.length ? ` Also: ${others.map((o) => `${o.m.label} ${o.va.toFixed(1)} vs ${o.vb.toFixed(1)} ${o.w.label}`).join("; ")}.` : "";
      card({ kind: "compare", effect: t.g, n: Math.min(t.xs.length, t.ys.length), mixed: split, tone: split ? "flat" : toneOf(t.g), title: `${t.x.label}: ${t.w.label}`,
        view: { headline: split ? "Mixed: some better, some worse" : `${t.g > 0 ? "Better" : "Worse"}: ${t.m.label.toLowerCase()}`, at: 0,
          lead: sides ? `Compares ${sides[0]} with ${sides[1]}.` : `Compares days ${t.w.within} ${t.x.phrase} with days without ${t.x.without} ${t.w.clear}.`,
          tables: [{ cols: ["Without", sides ? "With" : "After"], days: [t.C.length, t.A.length], rows: [t, ...others].map((o, k) => row(o.m.label, o.vb, o.va, o.g, { top: !k, word: o.g > 0 ? "better" : "worse", sub: o.w.label === t.w.label ? "" : o.w.label })) }],
          notes: [flag && "It's marked not tolerated in your Index.", t.w.near && !t.w.lo && "On the same day it can also run the other way: how you feel can change what you have."].filter(Boolean).join(" "),
          fine: `${bar(dl.fam[t.x.family], "comparisons")} Still a pattern, not proof: whatever else tends to happen around ${t.x.phrase} can't be ruled out. A planned test is how to be sure.` },
        body: `${t.m.label} averaged ${t.va.toFixed(1)} ${sides ? sides[0] : `on days ${t.w.within} ${t.x.phrase}`} (${t.A.length} days), vs ${t.vb.toFixed(1)} ${sides ? sides[1] : `on days without ${t.x.without} ${t.w.clear}`} (${t.C.length} days).${also}${flag ? " It's marked not tolerated in your Index." : ""} ${split ? "Some ratings went one way and some the other, so it's mixed." : t.g > 0 ? (sides ? "Better with it." : "Better afterwards.") : sides ? "Worse with it." : "Worse afterwards."}${t.w.near && !t.w.lo ? " On the same day it can also run the other way: how you feel can change what you have." : ""} ${bar(dl.fam[t.x.family], "comparisons")} Still a pattern, not proof: whatever else tends to happen around ${t.x.phrase} can't be ruled out. A planned test is how to be sure.` });
    });
    sl.found.forEach((t) => {
      const more = t.diff > 0, pct = (v) => Math.round(v * 100);
      const linked = t.x.names.reduce((s, nm) => s + (t.s.links[nm.trim().toLowerCase()] || 0), 0);
      card({ kind: "compare", effect: (more ? -1 : 1) * (Math.abs(t.diff) >= 0.4 ? CLEAR : NOISE), n: Math.min(t.a + t.b, t.c + t.d), tone: more ? "down" : "up",
        title: `${t.s.name}: ${more ? "more" : "less"} often after ${t.x.label}`,
        view: { headline: `${more ? "More" : "Less"} often`, at: 0, lead: `"With" is ${/^(Missing|More) /.test(t.x.label) ? t.x.label.charAt(0).toLowerCase() + t.x.label.slice(1) : t.x.label} ${t.w.label}. "Without" is none ${t.w.clear}.`,
          tables: [{ cols: ["Without", "With"], days: [t.c + t.d, t.a + t.b], rows: [row(t.s.name, t.r0, t.r1, t.r0 - t.r1, { top: true, pct: true, word: more ? "more often" : "less often" })] }],
          notes: linked ? `You linked them yourself ${linked} time${linked === 1 ? "" : "s"} too.` : "", fine: `${bar(sl.looks, "combinations")} A pattern, not proof.` },
        body: `${t.s.name} on ${t.a} of ${t.a + t.b} days with ${t.x.label.toLowerCase().startsWith("missing") || t.x.label.startsWith("More ") ? t.x.label.charAt(0).toLowerCase() + t.x.label.slice(1) : t.x.label} ${t.w.label} (${pct(t.r1)}%), vs ${t.c} of ${t.c + t.d} days without it ${t.w.clear} (${pct(t.r0)}%).${linked ? ` You linked them yourself ${linked} time${linked === 1 ? "" : "s"} too.` : ""} ${bar(sl.looks, "combinations")} A pattern, not proof.` });
    });
    nu?.found.forEach(({ top: t, others, split, linked }) => {
      const nm = t.n.label.replace(/^(?!Vitamin)./, (c) => c.toLowerCase()), pct = (v) => `${Math.round(v * 100)}%`;
      const line = (x) => x.s ? `${x.s.name} on ${pct(x.va)} vs ${pct(x.vb)}` : `${x.m.label} ${x.va.toFixed(1)} vs ${x.vb.toFixed(1)}`;
      const when = t.w.lag ? "the day after your" : "on your", low = t.w.lag ? "the day after" : "on";
      card({ kind: "compare", effect: t.s ? t.g * 2 : t.g, n: Math.min(t.A.length, t.C.length), mixed: split, tone: split ? "flat" : t.g > 0 ? "up" : "down", title: `More ${nm}: ${t.s ? `${t.s.name} ${t.g > 0 ? "less" : "more"} often` : `${t.g > 0 ? "better" : "worse"} ${t.m.label.toLowerCase()}`} ${t.w.label}`,
        view: { headline: split ? "Mixed: some better, some worse" : t.s ? `${t.g > 0 ? "Less" : "More"} often: ${t.s.name}` : `${t.g > 0 ? "Better" : "Worse"}: ${t.m.label.toLowerCase()}`, at: 0,
          lead: `Your lower days had ${showAmount(t.t.low, t.n.unit)} of ${nm} or less. Your higher ones had ${showAmount(t.t.high, t.n.unit)} or more.${t.w.lag ? " This is the day after." : ""}`,
          tables: [{ cols: ["Lower", "Higher"], days: [t.C.length, t.A.length], rows: [t, ...others].map((o, k) => row(o.s ? o.s.name : o.m.label, o.vb, o.va, o.g, { top: !k, pct: !!o.s, word: o.g > 0 ? "better" : "worse", sub: o.w.label === t.w.label ? "" : o.w.label })) }],
          notes: linked.length ? `Your ${linked.slice(0, 4).map((x) => x.label.replace(/^(?!Vitamin)./, (c) => c.toLowerCase())).join(", ")} tended to move with it, so it could be any of them, or just eating more or less overall.` : "",
          fine: `It cleared a deliberately high bar: it allows for the ${nu.looks} nutrition comparisons checked alongside it, and for good and bad days running in streaks. Still a pattern, not proof, and "higher" means high for you, not too much.` },
        body: `${t.s ? `${t.s.name} came up on ${pct(t.va)} of days` : `${t.m.label} averaged ${t.va.toFixed(1)}`} ${when} higher-${nm} days (${showAmount(t.t.high, t.n.unit)} or more, ${t.A.length} days), vs ${t.s ? pct(t.vb) : t.vb.toFixed(1)} ${low} your lower ones (${showAmount(t.t.low, t.n.unit)} or less, ${t.C.length} days).${others.length ? ` Also: ${others.map((o) => `${line(o)} ${o.w.label}`).join("; ")}.` : ""}${split ? " Some went one way and some the other, so it's mixed." : ""}${linked.length ? ` Your ${linked.slice(0, 4).map((x) => x.label.replace(/^(?!Vitamin)./, (c) => c.toLowerCase())).join(", ")} tended to move with it, so it could be any of them, or just eating more or less overall.` : ""} It cleared a deliberately high bar: it allows for the ${nu.looks} nutrition comparisons checked alongside it, and for good and bad days running in streaks. Still a pattern, not proof, and "higher" means high for you, not too much.` });
    });
    if (nu) card(nu.looks ? { kind: "info", tone: "flat", title: "Nutrition and how you feel",
      body: `Compared your higher and lower days for ${nu.checked.length} nutrient${nu.checked.length === 1 ? "" : "s"} (${nu.checked.map((x) => x.label.replace(/^(?!Vitamin)./, (c) => c.toLowerCase())).join(", ")}) with your ratings and symptoms, the same day and the next: ${nu.looks} comparisons. ${nu.found.length ? `${nu.found.length} stood out, ${nu.found.length === 1 ? "with" : "each with"} its own card.` : "Nothing stood out beyond what chance alone could produce."} Only days where most of your food had nutrition count, and supplements aren't included.` }
      : { kind: "waiting", tone: "flat", title: "Nutrition and how you feel", body: `Comparing what you eat with how you feel needs at least ${MIN_DAYS} days where most of your food has nutrition (${nu.usable} so far), with some higher and some lower days among them.` });
    const ate = [...dl.foods, ...dl.drinks], stood = dl.found.filter((f) => f.top.x.family === "food").length, many = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
    if (ate.length) card({ kind: "info", tone: "flat", title: "Foods and drinks", body: `Compared ${[dl.foods.length && many(dl.foods.length, "food"), dl.drinks.length && many(dl.drinks.length, "drink")].filter(Boolean).join(" and ")} you have often enough (${ate.slice(0, 8).map((x) => x.label).join(", ")}${ate.length > 8 ? ` and ${ate.length - 8} more` : ""}) with your ratings the same day, the next day and up to a week later. ${stood ? `${stood} stood out, ${stood === 1 ? "with" : "each with"} its own card.` : "Nothing stood out beyond what chance alone could produce."} That doesn't clear a food completely: a small effect can hide in ordinary ups and downs. A planned test gives a clearer answer.` });
    const found = dl.found.length + sl.found.length;
    if (dl.checked || sl.symptoms) card({ kind: "info", tone: "flat", title: "Delayed effects and symptom patterns",
      body: `Checked ${dl.checked} thing${dl.checked === 1 ? "" : "s"} you take, eat, drink or do for effects showing up 2–7 days later${dl.foods.length + dl.drinks.length ? " (foods and drinks sooner too)" : ""}${sl.symptoms ? `, and what tends to come before ${sl.symptoms} symptom${sl.symptoms === 1 ? "" : "s"}` : ""}: ${dl.looks + sl.looks} comparisons in all. ${found ? `${found} stood out, each with its own card.` : "Nothing stood out beyond what chance alone could produce."} The bar is high on purpose, so only strong, repeated patterns show up here.` });
  } else if (n >= 7) card({ kind: "waiting", tone: "flat", title: "Delayed effects and symptom patterns", body: `Looking for effects that show up days later needs at least three weeks of rated days (${n} so far).` });
  if (nutrition && n >= 7 && n < 21) card({ kind: "waiting", tone: "flat", title: "Nutrition and how you feel", body: `Comparing what you eat with how you feel needs at least ${MIN_DAYS} days where most of your food has nutrition.` });

  // ---- Meal plan ---------------------------------------------------------------------------
  const withMeals = E.map((e) => ({ e, m: mealsOn(data, e, e.date) })).filter((x) => x.m);
  if (withMeals.length >= 7) {
    const onPlan = withMeals.filter((x) => x.m.eaten === x.m.planned).map((x) => x.e);
    const offPlan = withMeals.filter((x) => x.m.eaten < x.m.planned).map((x) => x.e);
    const pct = Math.round(100 * withMeals.reduce((s, x) => s + x.m.eaten, 0) / withMeals.reduce((s, x) => s + x.m.planned, 0));
    const head = `${pct}% of planned meals eaten across ${withMeals.length} logged days.`;
    if (onPlan.length >= 4 && offPlan.length >= 4) {
      const gi = gapInfo(onPlan, offPlan), g = gi.g;
      const v = ["The plan is earning its keep.", "Off-plan days are better. Either the plan has something in it that doesn't suit you, or you go off-plan on easy days. Check the notes.", "No clear difference — the plan may be fine but not the lever."];
      card({ kind: "compare", gi, effect: g, n: Math.min(onPlan.length, offPlan.length), tone: toneOf(g), title: "Meal plan",
        view: view(gi, v, [table(onPlan, offPlan, ["Off plan", "On plan"], { gi })], { lead: head }),
        body: `${head} On-plan days average ${avg(onPlan).toFixed(1)} energy vs ${avg(offPlan).toFixed(1)} when meals were skipped or swapped.${infTxt(onPlan, offPlan)} ${say(gi, ...v)}` });
    } else card({ kind: "info", tone: "flat", title: "Meal plan", body: `${head}${offPlan.length < 4 ? " Nearly always on plan — no comparison possible yet." : ""}` });
  }

  // ---- Unplanned food -> next day --------------------------------------------------------
  const withExtras = P.filter((e) => (e.extras || []).length > 0);
  if (withExtras.length >= 5 && P.length >= 14) {
    const xa = nextDays(withExtras), ca = nextDays(P.filter((e) => !(e.extras || []).length));
    if (xa.length >= 4 && ca.length >= 4) {
      const gi = gapInfo(xa, ca), g = gi.g;
      const v = ["Extras aren't hurting — if anything the opposite.", "Something in the extras costs you the next day. Read those entries side by side — the repeated ingredient is the suspect.", "No next-day pattern from unplanned food so far."];
      card({ kind: "compare", gi, effect: g, n: Math.min(xa.length, ca.length), tone: toneOf(g), title: "Day after unplanned food",
        view: view(gi, v, [table(xa, ca, ["Nothing extra", "Unplanned"], { gi })], { lead: "How the next day goes after eating something off-plan." }),
        body: `Energy averages ${avg(xa).toFixed(1)} the day after you logged something off-plan, vs ${avg(ca).toFixed(1)} after days with nothing extra.${infTxt(xa, ca)} ${say(gi, ...v)}` });
    }
  }

  // ---- Workout plan ------------------------------------------------------------------------
  const withWo = E.map((e) => ({ e, w: workoutsOn(data, e, e.date) })).filter((x) => x.w?.planned);
  if (withWo.length >= 7) {
    const doneN = withWo.reduce((s, x) => s + x.w.done + x.w.mod, 0), planN = withWo.reduce((s, x) => s + x.w.planned, 0);
    const skipped = withWo.filter((x) => x.w.skip > 0);
    const full = withWo.filter((x) => x.w.done + x.w.mod === x.w.planned).map((x) => x.e);
    card({ kind: "info", tone: "flat", title: "Workout plan", body: `${Math.round(100 * doneN / planN)}% of planned workouts done across ${withWo.length} days${skipped.length ? `, with something skipped on ${skipped.length}` : ""}.` });
    const fa = nextDays(full), sa = nextDays(skipped.map((x) => x.e));
    if (fa.length >= 4 && sa.length >= 4) {
      const gi = gapInfo(fa, sa), g = gi.g;
      const v = ["Full days aren't costing you the next day. Room to hold steady or add slowly.", "The plan is above your ceiling right now. That doesn't mean stop — the next version should be smaller, built up from what you can repeat.", "No clear next-day difference. Steady ground."];
      card({ kind: "compare", gi, effect: g, n: Math.min(fa.length, sa.length), tone: toneOf(g), title: "Day after completing the plan",
        view: view(gi, v, [table(fa, sa, ["Scaled back", "Full day"], { gi })], { lead: "How the next day goes after a full workout day, compared with one you scaled back." }),
        body: `Energy ${avg(fa).toFixed(1)} the day after a full workout day, vs ${avg(sa).toFixed(1)} after a day you scaled back.${infTxt(fa, sa)} ${say(gi, ...v)}` });
    }
  }

  // ---- Notes ---------------------------------------------------------------------------------
  const flares = E.filter((e) => e.flare);
  if (flares.length >= 3) {
    const noted = flares.filter((e) => e.notes?.trim()).length;
    card({ kind: "info", tone: "flat", title: `${flares.length} flare days so far`, body: noted < flares.length ? `${flares.length - noted} of them have no notes. Flare days with notes are the most valuable entries you have — even "nothing was different" is useful.` : "Every flare has a note. Read them together sometime — the repeated word is usually the lead." });
  }
  const foodsOnly = data.foods.filter((x) => (x.kind || "food") === "food");
  const nt = foodsOnly.filter((x) => x.status === "not tolerated"), unk = foodsOnly.filter((x) => x.status === "unknown");
  if (foodsOnly.length >= 5) card({ kind: "info", tone: "flat", title: "Foods", body: `${foodsOnly.filter((x) => x.status === "tolerated").length} tolerated, ${nt.length} not, ${unk.length} untested. ${unk.length > 0 ? "Untested foods are your test queue — one at a time, three or four days each, only when nothing else is open." : "No untested foods left in the list."}` });

  return out.map((c) => ({ ...c, group: classify(c) }));
}
