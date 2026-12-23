// Detailed food tracking: saved products, servings, and what a portion of one
// adds up to. Pure functions only.
//
// data.products  [{ id, name, brand, codes, serving, servingGrams, per,
//                   nutrients, ingredients, allergens, source, sourceLink,
//                   kind, contents, archivedAt, createdAt, updatedAt }]
//   kind "supplement" keeps its label in `contents` instead (supplements.js)
// A logged food in entry.extras (or entry.drinks) made from one also carries:
//   productId   which product
//   portion     { grams, servings, label }   for one of `qty`
//   nut         nutrients for one of `qty`, as known when it was logged
// Simple mode never shows these three, and never removes them.
//
// A nutrient that isn't listed is missing, never 0.

export const NUTRIENTS = [
  { key: "calories", label: "Calories", unit: "" , main: true },
  { key: "protein", label: "Protein", unit: "g", main: true },
  { key: "carbs", label: "Carbs", unit: "g", main: true },
  { key: "fat", label: "Fat", unit: "g", main: true },
  { key: "fiber", label: "Fiber", unit: "g" },
  { key: "sugar", label: "Sugar", unit: "g" },
  { key: "addedSugar", label: "Added sugar", unit: "g" },
  { key: "satFat", label: "Saturated fat", unit: "g" },
  { key: "transFat", label: "Trans fat", unit: "g" },
  { key: "cholesterolMg", label: "Cholesterol", unit: "mg" },
  { key: "sodiumMg", label: "Sodium", unit: "mg" },
  { key: "potassiumMg", label: "Potassium", unit: "mg" },
  { key: "calciumMg", label: "Calcium", unit: "mg" },
  { key: "ironMg", label: "Iron", unit: "mg" },
  { key: "magnesiumMg", label: "Magnesium", unit: "mg" },
  { key: "zincMg", label: "Zinc", unit: "mg" },
  { key: "vitaminAUg", label: "Vitamin A", unit: "µg" },
  { key: "vitaminCMg", label: "Vitamin C", unit: "mg" },
  { key: "vitaminDUg", label: "Vitamin D", unit: "µg" },
  { key: "b12Ug", label: "Vitamin B12", unit: "µg" },
  { key: "folateUg", label: "Folate", unit: "µg" },
];
const KEYS = new Set(NUTRIENTS.map((n) => n.key));
const round = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
const text = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n).trim();
const amount = (v, max) => { const x = typeof v === "string" && !v.trim() ? NaN : Number(v); return v != null && Number.isFinite(x) && x >= 0 && x <= max ? x : null; };

export const cleanNutrients = (n) => Object.fromEntries(Object.entries(n && typeof n === "object" && !Array.isArray(n) ? n : {})
  .filter(([k]) => KEYS.has(k)).map(([k, v]) => [k, amount(v, 1000000)]).filter(([, v]) => v != null));

// "1 BAR (52 g)" is 52, "2/3 cup (65g)" is 65, "355ml" is 355 (close enough
// for drinks: 1 ml of water weighs 1 g), "8 fl oz" is 237, "1 oz" is 28.
// No weight in it: null, and portions are counted in servings instead.
export function gramsIn(serving) {
  const s = String(serving || "").toLowerCase().replace(/,(\d)/g, ".$1");
  const pick = (re, f) => { const all = [...s.matchAll(re)]; return all.length ? Number(all[all.length - 1][1]) * f : null; };
  const g = pick(/(\d+(?:\.\d+)?)\s*(?:g|gr|gram|grams|grm|ml|mlt|milliliters?)\b/g, 1) ?? pick(/(\d+(?:\.\d+)?)\s*fl\.?\s*oz\b/g, 29.57) ?? pick(/(\d+(?:\.\d+)?)\s*oz\b/g, 28.35);
  return g > 0 && g <= 10000 ? round(g) : null;
}

// Which product an Index supplement was, from which day; see supplements.js.
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
export const positive = (v, max) => { const x = Number(v); return v != null && v !== "" && Number.isFinite(x) && x > 0 && x <= max ? x : null; };

export const cleanMatches = (list) => (Array.isArray(list) ? list : [])
  .filter((m) => m && isDate(m.from))
  .map((m) => ({ productId: text(m.productId, 64), servings: positive(m.servings, 1000) ?? 1, of: positive(m.of, 1e6), unit: text(m.unit, 20), from: m.from }))
  .slice(-100);

// A label's rows as printed; see supplements.js.
const cleanContents = (list) => (Array.isArray(list) ? list : []).filter((r) => r && text(r.name, 160))
  .map((r) => ({ name: text(r.name, 160), amount: amount(r.amount, 1e9), unit: text(r.unit, 30), in: text(r.in, 160), ...(r.form !== undefined && { form: text(r.form, 200) }) })).slice(0, 150);

// Tidies saved or imported products. The database refuses anything invalid,
// and one bad row would hold up every other save.
export const cleanProducts = (list, now) => (Array.isArray(list) ? list : [])
  .filter((p) => p && p.id && text(p.name, 160))
  .map((p) => {
    const g = amount(p.servingGrams, 10000);
    return {
      id: String(p.id), name: text(p.name, 160), brand: text(p.brand, 120),
      codes: [...new Set((Array.isArray(p.codes) ? p.codes : []).map((c) => text(c, 40)).filter(Boolean))].slice(0, 20),
      serving: text(p.serving, 80), servingGrams: g > 0 ? g : null, per: p.per === "serving" ? "serving" : "100 g",
      nutrients: cleanNutrients(p.nutrients), ingredients: text(p.ingredients, 6000),
      allergens: (Array.isArray(p.allergens) ? p.allergens : []).map((a) => text(a, 60)).filter(Boolean).slice(0, 60),
      source: text(p.source, 60), sourceLink: /^https:\/\//.test(p.sourceLink || "") ? text(p.sourceLink, 300) : "",
      kind: p.kind === "supplement" ? "supplement" : "food", contents: p.kind === "supplement" ? cleanContents(p.contents) : [],
      archivedAt: p.archivedAt || "", createdAt: p.createdAt || now, updatedAt: p.updatedAt || now,
    };
  });

const kindOf = (p) => (p.kind === "supplement" ? "supplement" : "food");
export const activeProducts = (data, kind = "food") => (data.products || []).filter((p) => !p.archivedAt && kindOf(p) === kind);
export const productByCode = (data, code, kind) => activeProducts(data, kind).find((p) => p.codes.includes(code)) || null;
export const productById = (data, id) => (id && (data.products || []).find((p) => p.id === id)) || null;
// The list with this product in it, new or changed.
export const withProduct = (list, p) => ((list || []).some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...(list || []), p]);

// What to call it on the day: the brand in front, unless it's already there.
export const fullName = (p) => {
  const b = text(p.brand, 120).split(",")[0].trim(), n = text(p.name, 160);
  return b && !n.toLowerCase().includes(b.toLowerCase()) ? `${b} ${n}` : n;
};

// One portion of a product. Give grams, or a number of servings. Nutrients
// come out empty when the label's basis can't be turned into this portion
// (per 100 g, but nobody listed what a serving weighs).
export function portionOfProduct(p, { grams, servings }) {
  const g = grams > 0 ? grams : servings > 0 && p.servingGrams ? servings * p.servingGrams : null;
  const n = servings > 0 ? servings : g && p.servingGrams ? g / p.servingGrams : null;
  const times = p.per === "serving" ? n : g ? g / 100 : null;
  const nut = times ? Object.fromEntries(Object.entries(p.nutrients || {}).map(([k, v]) => [k, round(v * times)])) : {};
  const trim = (x) => String(Math.round(x * 100) / 100);
  const label = servings > 0 && p.serving ? (servings === 1 ? p.serving : `${trim(servings)} × ${p.serving}`) : grams > 0 ? `${trim(grams)} g` : servings > 0 ? `${trim(servings)} serving${servings === 1 ? "" : "s"}` : "";
  return { portion: { grams: g ? round(g) : null, servings: n ? Math.round(n * 1000) / 1000 : null, label }, nut };
}

// The numbers as a US label shows them, per serving, for the edit form.
export const perServing = (p) => (p.per === "serving" ? { ...p.nutrients } : p.servingGrams ? portionOfProduct(p, { servings: 1 }).nut : null);

// Volunteer-entered numbers can be impossible. Says so, instead of trusting them.
export function looksOff(p) {
  const g = p.per === "serving" ? p.servingGrams : 100, n = p.nutrients || {};
  if (!g) return false;
  const k = 100 / g, m = ["protein", "carbs", "fat"].map((x) => (n[x] ?? 0) * k);
  const sum = m[0] + m[1] + m[2];
  if (sum > 105 || (n.calories ?? 0) * k > 920) return true;
  const known = ["protein", "carbs", "fat"].every((x) => n[x] != null), est = m[0] * 4 + m[1] * 4 + m[2] * 9, cal = (n.calories ?? 0) * k;
  return known && n.calories != null && Math.abs(est - cal) > Math.max(120, est * 0.5);
}

export const showAmount = (v, unit) => (v == null ? "—" : `${v >= 100 ? Math.round(v) : Math.round(v * 10) / 10}${unit ? ` ${unit}` : ""}`);

// A day added up from the nutrition saved with each food and drink.
//   totals  { key: { value, from } }   from = how many logged things list it
//   known   things with any nutrition    logged  everything eaten or drunk
// A nutrient nobody listed has no total, rather than 0.
export function dayNutrition(entry) {
  const things = [...(entry?.extras || []), ...(entry?.drinks || [])], totals = {};
  let known = 0;
  for (const x of things) {
    const nut = cleanNutrients(x.nut), keys = Object.keys(nut);
    if (!keys.length) continue;
    known += 1;
    for (const k of keys) { const t = (totals[k] ||= { value: 0, from: 0 }); t.value += nut[k] * (x.qty || 1); t.from += 1; }
  }
  return { totals, known, logged: things.length + (entry?.meals || []).length };
}

// The product details travel with a logged food only while it's still that
// food: retyping the name to something else drops them.
export const PRODUCT_FIELDS = ["productId", "portion", "nut"];
export const carry = (x) => Object.fromEntries(PRODUCT_FIELDS.filter((k) => x[k] !== undefined).map((k) => [k, x[k]]));
export const withoutProduct = (x) => { const y = { ...x }; PRODUCT_FIELDS.forEach((k) => delete y[k]); return y; };
// For Repeat: the same portion, with the product as it stands now, so a
// correction made since then counts. The older day keeps what it had.
export function again(x, products) {
  const p = x.productId && (products || []).find((y) => y.id === x.productId), was = x.portion;
  if (!p || !was || !(was.grams > 0 || was.servings > 0)) return x;
  const byGrams = was.grams > 0 && was.label === `${Math.round(was.grams * 100) / 100} g`;
  if (!byGrams && !(was.servings > 0)) return x;
  const { portion, nut } = portionOfProduct(p, byGrams ? { grams: was.grams } : { servings: was.servings });
  return { ...x, portion, nut, ...(x.size !== undefined && x.size === was.label ? { size: portion.label } : {}) };
}
// The same again only if the nutrition matches too: a product corrected
// since then gets its own line, not another helping of the old numbers.
const flat = (n) => Object.entries(n || {}).sort(([a], [b]) => a.localeCompare(b)).join();
export const sameFood = (a, b) => (a.productId || "") === (b.productId || "") && (a.portion?.label || "") === (b.portion?.label || "") && flat(a.nut) === flat(b.nut);
