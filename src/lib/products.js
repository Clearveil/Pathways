// Finds a product by its barcode in free public databases. The barcode is
// all that's sent: no name, account or health data.
//   NIH supplement labels   exact barcode match, supplements
//   Open Food Facts         packaged food, volunteer-entered (ODbL: credit it)
//   USDA FoodData Central   groceries the first two don't have
// "Not found" and "couldn't check" are different answers and stay different.
// A nutrient nobody listed is left out, never counted as zero.

// ---- barcode numbers -------------------------------------------------------
const checkDigit = (body) => {
  let s = 0;
  [...body].reverse().forEach((d, i) => { s += Number(d) * (i % 2 ? 1 : 3); });
  return String((10 - (s % 10)) % 10);
};
const validGtin = (c) => /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(c) && checkDigit(c.slice(0, -1)) === c.slice(-1);
// The short codes on small packs (UPC-E) stand for a full 12-digit one.
export function expandUpcE(c) {
  if (!/^[01]\d{7}$/.test(c)) return "";
  const n = c[0], d = c.slice(1, 7), l = d[5];
  const body = n + (l <= "2" ? d.slice(0, 2) + l + "0000" + d.slice(2, 5) : l === "3" ? d.slice(0, 3) + "00000" + d.slice(3, 5) : l === "4" ? d.slice(0, 4) + "00000" + d[4] : d.slice(0, 5) + "0000" + l);
  return checkDigit(body) === c[7] ? body + c[7] : "";
}
// Digits only, full length, check digit verified. "" if it isn't a real one.
// A US 12-digit code is often read as 13 with a 0 in front: kept as 12, so
// one product always has one number.
export function cleanCode(raw) {
  let c = String(raw || "").replace(/\D/g, "");
  if (c.length === 13 && c[0] === "0") c = c.slice(1);
  if (c.length === 8 && !validGtin(c)) return expandUpcE(c);
  return validGtin(c) ? c : "";
}
export const gtin14 = (c) => String(c).replace(/\D/g, "").padStart(14, "0");
const same = (a, b) => !!String(a || "").replace(/\D/g, "") && gtin14(a) === gtin14(b);

// ---- asking ------------------------------------------------------------------
async function ask(url, ms = 9000) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(r.status === 429 ? "asked too often, try again in a bit" : `answered ${r.status}`);
    return await r.json();
  } catch (e) {
    throw new Error(e.name === "AbortError" ? "took too long" : /fetch|load failed|network/i.test(e.message) ? "no connection" : e.message);
  } finally { clearTimeout(t); }
}
const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const only = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));
const tidy = (s) => String(s || "").replace(/\s+/g, " ").trim();

// ---- each source, turned into the same shape -----------------------------------
// { source, link, barcode, kind, name, brand, serving, per, nutrients, contents, ingredients, allergens }
const OFF_FIELDS = "code,product_name,product_name_en,brands,serving_size,ingredients_text,ingredients_text_en,allergens_tags,nutriments";
const list = (v) => (Array.isArray(v) ? v : String(v || "").split(","));
// Volunteers sometimes type milligrams into a grams box, which makes a can of
// cola hold 46 g of sodium. More than this in 100 g can't be right, so it's
// treated as not listed. Set well above electrolyte powders and vitamin
// drinks, which really are high. A liquid can't hold as much as a powder.
const MOST = { sodiumMg: 40000, potassiumMg: 25000, calciumMg: 40000, magnesiumMg: 20000, ironMg: 1000, zincMg: 1500, cholesterolMg: 4000 };
export const possible = (n, serving) => {
  const liquid = /\d\s*(ml|fl\.?\s*oz)\b/i.test(serving || "");
  return Object.fromEntries(Object.entries(n).filter(([k, v]) => !(v > (MOST[k] ?? Infinity) / (liquid ? 4 : 1))));
};
function offShape(p, code) {
  const n = p.nutriments || {}, g = (k) => num(n[k + "_100g"]);
  const x = (k, times) => { const v = g(k); return v == null ? null : Math.round(v * times * 100) / 100; };   // they store everything in grams
  return {
    source: "Open Food Facts", link: `https://world.openfoodfacts.org/product/${code}`, barcode: code, kind: "food",
    name: tidy(p.product_name || p.product_name_en), brand: list(p.brands).map((b) => tidy(b.replace(/^xx:/, "").replace(/-/g, " "))).filter(Boolean)[0] || "", serving: tidy(p.serving_size), per: "100 g",
    nutrients: possible(only({ calories: g("energy-kcal"), protein: g("proteins"), carbs: g("carbohydrates"), fat: g("fat"), fiber: g("fiber"), sugar: g("sugars"), addedSugar: g("added-sugars"), satFat: g("saturated-fat"), transFat: g("trans-fat"),
      cholesterolMg: x("cholesterol", 1e3), sodiumMg: x("sodium", 1e3), potassiumMg: x("potassium", 1e3), calciumMg: x("calcium", 1e3), ironMg: x("iron", 1e3), magnesiumMg: x("magnesium", 1e3), zincMg: x("zinc", 1e3), vitaminCMg: x("vitamin-c", 1e3),
      vitaminAUg: x("vitamin-a", 1e6), vitaminDUg: x("vitamin-d", 1e6), b12Ug: x("vitamin-b12", 1e6), folateUg: x("vitamin-b9", 1e6) }), p.serving_size),
    contents: [], ingredients: tidy(p.ingredients_text_en || p.ingredients_text), allergens: list(p.allergens_tags).filter(Boolean).map((a) => a.replace(/^\w\w:/, "").replace(/-/g, " ")),
  };
}
export async function fromOpenFoodFacts(code) {
  const p = (await ask(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`))?.product;
  return p ? offShape(p, code) : null;
}
// Search by name. Run on a tap, never while typing: they allow 10 a minute.
export async function searchFoods(q) {
  const r = await ask(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=en&page_size=30&fields=${OFF_FIELDS}`);
  const seen = new Set();
  return (r?.hits || []).map((h) => offShape(h, cleanCode(h.code))).filter((x) => {
    const k = `${x.brand}|${x.name}`.toLowerCase();
    return x.name && !seen.has(k) && seen.add(k);
  }).sort((x, y) => (y.nutrients.calories != null) - (x.nutrients.calories != null)).slice(0, 12);
}

const USDA_IDS = { 1008: "calories", 1003: "protein", 1005: "carbs", 1004: "fat", 1079: "fiber", 2000: "sugar", 1235: "addedSugar", 1258: "satFat", 1257: "transFat", 1253: "cholesterolMg", 1093: "sodiumMg", 1092: "potassiumMg", 1087: "calciumMg", 1089: "ironMg", 1090: "magnesiumMg", 1095: "zincMg", 1162: "vitaminCMg", 1106: "vitaminAUg", 1114: "vitaminDUg", 1178: "b12Ug", 1177: "folateUg" };
export async function fromUsda(code, key) {
  const r = await ask(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${gtin14(code)}&dataType=Branded&pageSize=5`);
  const p = (r?.foods || []).find((f) => same(f.gtinUpc, code));
  if (!p) return null;
  return {
    source: "USDA FoodData Central", link: `https://fdc.nal.usda.gov/food-details/${p.fdcId}/nutrients`, barcode: code, kind: "food",
    name: tidy(p.description), brand: tidy(p.brandName || p.brandOwner), serving: tidy(p.householdServingFullText || (p.servingSize ? `${p.servingSize} ${p.servingSizeUnit || ""}` : "")), per: "100 g",
    nutrients: only(Object.fromEntries((p.foodNutrients || []).filter((x) => USDA_IDS[x.nutrientId]).map((x) => [USDA_IDS[x.nutrientId], num(x.value)]))),
    contents: [], ingredients: tidy(p.ingredients), allergens: [],
  };
}

export async function fromNih(code) {
  const base = "https://api.ods.od.nih.gov/dsld/v9/";
  const r = await ask(`${base}search-filter?q=${code.length === 13 && code[0] === "0" ? code.slice(1) : code}&size=5`);
  const labels = (await Promise.all((r?.hits || []).map((h) => ask(`${base}label/${h._id}`)))).filter((l) => l && same(l.upcSku, code));
  if (!labels.length) return null;
  // The same barcode can have several labels over the years: newest still sold first.
  const l = labels.sort((a, b) => (a.offMarket ? 1 : 0) - (b.offMarket ? 1 : 0) || String(b.entryDate).localeCompare(String(a.entryDate)))[0];
  const s = l.servingSizes?.[0];
  return {
    source: "NIH supplement labels", link: `https://dsld.od.nih.gov/label/${l.id}`, barcode: code, kind: "supplement",
    name: tidy(l.fullName), brand: tidy(l.brandName), serving: s ? tidy(`${s.minQuantity ?? ""} ${s.unit || ""}`) : "", per: "serving",
    nutrients: {},
    contents: (l.ingredientRows || []).map((i) => { const q = i.quantity?.[0]; return { name: tidy(i.name), amount: num(q?.quantity), unit: /^np$/i.test(q?.unit || "") ? "" : tidy(q?.unit) }; }).filter((i) => i.name),
    ingredients: (l.otheringredients?.ingredients || []).map((i) => tidy(i.name)).filter(Boolean).join(", "), allergens: [], offMarket: !!l.offMarket,
  };
}

// Asks NIH and Open Food Facts together, then USDA if they came up short.
// Returns { product, sources: [{ name, answer: "found"|"no"|"failed", why }], checked }
// `checked` is false when a source failed, so "not found" can't be claimed.
// With food: true, a product both know (a protein powder) comes back with its
// nutrition label rather than its supplement label.
export async function lookup(code, { usdaKey, food } = {}) {
  const sources = [];
  const run = async (name, fn) => {
    try { const p = await fn(); sources.push({ name, answer: p ? "found" : "no" }); return p; }
    catch (e) { sources.push({ name, answer: "failed", why: e.message }); return null; }
  };
  const [nih, off] = await Promise.all([run("NIH supplement labels", () => fromNih(code)), run("Open Food Facts", () => fromOpenFoodFacts(code))]);
  let product = food && off?.name && off.nutrients.calories != null ? off : nih || (off?.name ? off : null);
  if (!nih && usdaKey && (!product || product.nutrients.calories == null)) {
    const usda = await run("USDA FoodData Central", () => fromUsda(code, usdaKey));
    if (usda) product = usda;
  }
  return { product: product || off, sources, checked: sources.every((s) => s.answer !== "failed") };
}
