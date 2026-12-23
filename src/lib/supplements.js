// Supplements matched to their exact product: what's on the label, how much of
// it a dose is, and what that adds up to on a day. Pure functions only.
//
// A supplement product (products.kind "supplement") keeps its label as printed:
//   contents  [{ name, amount, unit, in, form }]   per serving; amount null = the
//             label doesn't say; `in` = part of the row with that name;
//             `form` = the exact form, "Methylcobalamin" (missing on labels
//             saved before it was kept, "" when none is given)
// An Index supplement keeps every match it has had, oldest first:
//   matches   [{ productId, servings, of, unit, from }]
//             "`of` `unit` is `servings` servings", from that day on. `of` is
//             null when no dose is written down: then it's per time taken.
//             productId "" means it was unmatched that day.
// Days before the first match aren't counted: nobody said what was taken.
import { NUTRIENTS, cleanMatches, perServing, positive } from "./nutrition.js";
import { doseHistory, doseOn } from "./utils.js";
import { partsOf } from "./dose.js";

const text = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n).trim();

// ---- serving sizes -----------------------------------------------------------
// The same thing as a dose the Index understands: { amount: 2, unit: "capsule" }.
// Anything it has no unit for (a gummy, a spray, a stick pack) is one serving.
export function servingDose(serving) {
  const m = /^(\d+(?:\.\d+)?)\s*(.+)$/.exec(text(serving, 80)), n = m ? Number(m[1]) : 0, u = m ? m[2].toLowerCase() : "";
  const unit = /cap(?:sule|let)?s?\b|softgel|vegcap/.test(u) ? (/caplet/.test(u) ? "tablet" : "capsule") : /tablet|lozenge/.test(u) ? "tablet" : /\bpills?\b/.test(u) ? "pill" : /scoop/.test(u) ? "scoop" : /\bdrops?\b/.test(u) ? "drops"
    : /^(?:g|grams?)\b/.test(u) ? "g" : /^(?:mg|milligrams?)\b/.test(u) ? "mg" : /^(?:ml|milliliters?)\b/.test(u) ? "ml" : "";
  return n > 0 && unit ? { amount: n, unit } : { amount: 1, unit: "serving" };
}

const MASS = { g: 1000, gram: 1000, grams: 1000, "gram(s)": 1000, mg: 1, "milligram(s)": 1, mcg: 0.001, "µg": 0.001, ug: 0.001, "microgram(s)": 0.001 };
const PIECES = new Set(["capsule", "tablet", "pill"]);
const words = (s) => new Set((String(s || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []));
// How many servings a dose is, worked out from the label. null: it can't be
// told, so the person says.
export function guessServings(product, name, amount, unit) {
  const amt = Number(amount), u = String(unit || "");
  if (!(amt > 0)) return null;
  const s = servingDose(product.serving), fit = (x) => (x >= 0.05 && x <= 50 ? Math.round(x * 1000) / 1000 : null);
  if (u === "serving") return fit(amt);
  if (u === s.unit || (PIECES.has(u) && PIECES.has(s.unit))) return fit(amt / s.amount);
  const size = (r) => (u === "IU" ? (/^iu$/i.test(r.unit) ? r.amount : null) : MASS[u] && MASS[r.unit.toLowerCase()] ? (r.amount * MASS[r.unit.toLowerCase()]) / MASS[u] : null);
  const rows = (product.contents || []).filter((r) => !r.in && r.amount > 0 && size(r)), mine = words(name);
  const named = rows.filter((r) => [...words(r.name)].some((w) => mine.has(w) && w !== "vitamin"));
  const pick = named.length === 1 ? named[0] : !named.length && rows.length === 1 ? rows[0] : null;
  return pick ? fit(amt / size(pick)) : null;
}

// ---- which product, on which day ------------------------------------------------
export const matchOn = (i, date) => { const m = (i.matches || []).filter((x) => x.from <= date).pop(); return m?.productId ? m : null; };
export const currentMatch = (i) => { const m = (i.matches || []).at(-1); return m?.productId ? m : null; };
// Adds a match, keeping the ones before it. A second one on the same day
// replaces that day's. Starting earlier than the last one isn't possible.
export function withMatch(matches, m) {
  const old = matches || [], from = old.length && old.at(-1).from > m.from ? old.at(-1).from : m.from;
  return cleanMatches([...old.filter((x) => x.from < from), { ...m, from }]);
}
// The servings in `amount` `unit` going by a match, or null if the dose is
// now counted in something else than when it was matched.
export function servingsBy(m, amount, unit) {
  const amt = positive(amount, 1e6);
  if (m.of == null) return amt == null ? m.servings : null;
  return amt != null && (unit || "") === m.unit ? (m.servings * amt) / m.of : null;
}
const unitOn = (data, i, ds) => {
  let unit = i.doseUnit || "";
  const h = doseHistory(data, i.id);
  for (let k = h.length - 1; k >= 0 && h[k].date > ds; k--) unit = h[k].fromUnit || unit;
  return unit;
};
export function servingsTaken(data, i, entry) {
  const m = matchOn(i, entry.date);
  if (!m) return null;
  const plan = doseOn(data, i, entry.date), amount = entry.doses?.[i.id] ?? (plan == null ? null : plan / partsOf(i));
  // Matched again since: that was for a new dose, so this one's unit stands.
  return servingsBy(m, amount, m === i.matches.at(-1) ? unitOn(data, i, entry.date) : m.unit);
}

// ---- vitamins and minerals --------------------------------------------------------
// Label rows that are the nutrient itself. "Magnesium 120 mg" is magnesium.
// "Magnesium Glycinate 2000 mg" is the whole compound, most of it not
// magnesium, so it's listed under its own name and never converted.
const IS = [
  ["vitaminAUg", /^vitamin a$/], ["vitaminCMg", /^vitamin c$/], ["vitaminDUg", /^vitamin d-?[23]?$/], ["b12Ug", /^vitamin b-?12$/], ["folateUg", /^(?:folate|folic acid)$/],
  ["calciumMg", /^calcium$/], ["ironMg", /^iron$/], ["magnesiumMg", /^magnesium$/], ["zincMg", /^zinc$/], ["sodiumMg", /^sodium$/], ["potassiumMg", /^potassium$/],
];
// More than this in a serving is a misprint (one label has 1000 mg of B12).
const MOST = { vitaminAUg: 30000, vitaminCMg: 20000, vitaminDUg: 1300, b12Ug: 20000, folateUg: 30000, calciumMg: 5000, ironMg: 350, magnesiumMg: 3000, zincMg: 300, sodiumMg: 10000, potassiumMg: 10000 };
const LABEL = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n]));
const bare = (name) => String(name || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
// { key, value } in the unit the food side uses, or null to leave it as printed.
// Factors from NIH and the FDA: vitamin D 40 IU = 1 mcg; vitamin A in
// supplements 1 IU = 0.3 mcg RAE; folic acid 1 mcg = 1.7 mcg DFE.
export function asNutrient(row) {
  const name = bare(row.name), hit = IS.find(([, re]) => re.test(name));
  if (!hit || !(row.amount >= 0) || row.amount == null) return null;
  const key = hit[0], u = String(row.unit || "").toLowerCase().trim(), dfe = /\bdfe\b/.test(u), base = u.replace(/\s*(?:dfe|rae)\b/, "").trim();
  let v = null;
  if (base === "iu") v = key === "vitaminDUg" ? row.amount / 40 : key === "vitaminAUg" ? row.amount * 0.3 : null;
  else if (MASS[base]) v = (row.amount * MASS[base]) / (LABEL[key].unit === "mg" ? 1 : 0.001);
  if (v == null) return null;
  if (name === "folic acid" && !dfe) v *= 1.7;
  return v <= MOST[key] ? { key, value: Math.round(v * 1000) / 1000 } : null;
}
// A label split into vitamins and minerals the food side also counts, and
// everything else as printed.
export function readLabel(contents) {
  const rows = contents || [], known = new Set(), nutrients = {}, other = [];
  const folate = rows.some((r) => !r.in && bare(r.name) === "folate");
  rows.filter((r) => !r.in).forEach((r) => {
    if (folate && bare(r.name) === "folic acid") return;      // the same folate, said twice
    const n = asNutrient(r);
    if (n) { known.add(r.name); nutrients[n.key] = (nutrients[n.key] || 0) + n.value; } else other.push(r);
  });
  // Parts of a blend or a food count too, but the forms listed under a
  // nutrient ("Folate: as folic acid") are that same nutrient.
  rows.filter((r) => r.in && !known.has(r.in)).forEach((r) => { const n = asNutrient(r); if (n) nutrients[n.key] = (nutrients[n.key] || 0) + n.value; else other.push(r); });
  return { nutrients, other };
}

// A product known only from a food database (many protein and electrolyte
// powders), with its label rows made from its nutrition.
export function asSupplement(p) {
  const n = p.contents?.length ? null : perServing(p) || {};
  return { ...p, kind: "supplement", contents: n ? NUTRIENTS.filter((x) => n[x.key] != null).map((x) => ({ name: x.label, amount: n[x.key], unit: x.unit === "µg" ? "mcg" : x.unit, in: "" })) : p.contents };
}
// Calories only for people who asked to see them.
export const labelRows = (p, calories) => (p.contents || []).filter((r) => calories || !/^(?:calories|energy)\b/i.test(r.name));
export const rowAmount = (r) => (r.amount == null ? "amount not listed" : `${r.amount >= 100 ? Math.round(r.amount).toLocaleString("en-US") : Math.round(r.amount * 100) / 100}${r.unit ? ` ${text(r.unit, 30).replace(/[{}]/g, "").replace(/^gram\(s\)$/i, "g").replace(/\((?:e?s|ies)\)/gi, "").replace(/^Calories?$/i, "")}`.trimEnd() : ""}`);

// ---- a day added up ---------------------------------------------------------------
//   totals  { key: { value, from: [names] } }   the vitamins and minerals food has too
//   other   [{ name, amount, unit, from }]       everything else on the labels
//   counted, taken   supplements it could count, of those taken
export function daySupplements(data, entry, calories) {
  const byId = new Map((data.interventions || []).map((i) => [i.id, i])), products = new Map((data.products || []).map((p) => [p.id, p]));
  const items = (entry?.taken || []).map((id) => byId.get(id)).filter((i) => i?.type === "supplement");
  const totals = {}, other = new Map();
  let counted = 0;
  items.forEach((i) => {
    const m = matchOn(i, entry.date), p = m && products.get(m.productId), n = p ? servingsTaken(data, i, entry) : null;
    if (!(n > 0) || !p.contents?.length) return;
    counted += 1;
    const label = readLabel(labelRows(p, calories));
    Object.entries(label.nutrients).forEach(([k, v]) => { const t = (totals[k] ||= { value: 0, from: [] }); t.value += v * n; t.from.push(i.name); });
    label.other.forEach((r) => {
      const k = `${r.name.toLowerCase()}|${r.amount == null ? "" : r.unit.toLowerCase()}`, o = other.get(k) || { name: r.name, amount: r.amount == null ? null : 0, unit: r.unit, from: [] };
      if (r.amount != null) o.amount += r.amount * n;
      if (!o.from.includes(i.name)) o.from.push(i.name);
      other.set(k, o);
    });
  });
  const extra = (entry?.routineExtras || []).filter((x) => x.kind === "supplement").length;
  return { totals, other: [...other.values()], counted, taken: items.length + extra };
}
export const anyMatched = (data) => (data.interventions || []).some((i) => i.type === "supplement" && !i.archivedAt && currentMatch(i));
