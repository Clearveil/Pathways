// Finds a product by its barcode in free public databases. The barcode is
// all that's sent: no name, account or health data.
//   NIH supplement labels   exact barcode match, supplements
//   Open Food Facts         packaged food, volunteer-entered (ODbL: credit it)
//   USDA FoodData Central   groceries the first two don't have (through our
//                           own server, see identify)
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
async function ask(url, ms = 9000, headers) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { signal: stop.signal, ...(headers && { headers }) });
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

// NIH writes "2 Capsule(s)", "{Capsule(s)}", "1 Gummy(ies)".
export function servingText(qty, unit) {
  const one = !(Number(qty) > 1);
  const u = tidy(unit).replace(/[{}]/g, "").replace(/y\(ies\)/gi, one ? "y" : "ies").replace(/\((e?s)\)/gi, (_, s) => (one ? "" : s)).trim();
  return tidy(`${qty ?? ""} ${/^m[lg]$/i.test(u) ? u : u.toLowerCase()}`).slice(0, 80);
}

// ---- each source, turned into the same shape -----------------------------------
// { source, link, barcode, kind, name, brand, serving, per, nutrients, contents, ingredients, allergens }
const OFF_FIELDS = "code,product_name,product_name_en,brands,serving_size,ingredients_text,ingredients_text_en,allergens_tags,traces_tags,nutriments";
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
const tags = (v) => list(v).filter(Boolean).map((a) => a.replace(/^\w\w:/, "").replace(/-/g, " "));
// Traces are kept apart by them; here they join the list the way a label says it.
const offList = (p) => { const s = tidy(p.ingredients_text_en || p.ingredients_text), t = tags(p.traces_tags); return s && t.length && !/may contain/i.test(s) ? `${s.replace(/[.\s]+$/, "")}. May contain: ${t.join(", ")}` : s; };
function offShape(p, code) {
  const n = p.nutriments || {}, g = (k) => num(n[k + "_100g"]);
  const x = (k, times) => { const v = g(k); return v == null ? null : Math.round(v * times * 100) / 100; };   // they store everything in grams
  return {
    source: "Open Food Facts", link: `https://world.openfoodfacts.org/product/${code}`, barcode: code, kind: "food",
    name: tidy(p.product_name || p.product_name_en), brand: list(p.brands).map((b) => tidy(b.replace(/^xx:/, "").replace(/-/g, " "))).filter(Boolean)[0] || "", serving: tidy(p.serving_size), per: "100 g",
    nutrients: possible(only({ calories: g("energy-kcal"), protein: g("proteins"), carbs: g("carbohydrates"), fat: g("fat"), fiber: g("fiber"), sugar: g("sugars"), addedSugar: g("added-sugars"), satFat: g("saturated-fat"), transFat: g("trans-fat"),
      cholesterolMg: x("cholesterol", 1e3), sodiumMg: x("sodium", 1e3), potassiumMg: x("potassium", 1e3), calciumMg: x("calcium", 1e3), ironMg: x("iron", 1e3), magnesiumMg: x("magnesium", 1e3), zincMg: x("zinc", 1e3), vitaminCMg: x("vitamin-c", 1e3),
      vitaminAUg: x("vitamin-a", 1e6), vitaminDUg: x("vitamin-d", 1e6), b12Ug: x("vitamin-b12", 1e6), folateUg: x("vitamin-b9", 1e6) }), p.serving_size),
    contents: [], ingredients: offList(p), allergens: tags(p.allergens_tags),
  };
}
export async function fromOpenFoodFacts(code) {
  const p = (await ask(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`))?.product;
  return p ? offShape(p, code) : null;
}
// Search by name. Run on a tap, never while typing: they allow 10 a minute.
// Their search only looks at the product's name, so "larabar carrot cake"
// finds nothing on its own: the brand is kept somewhere else, where only a
// part-of-word match works, and capitals count. Each word may match either.
const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const FILLER = new Set(["a", "an", "and", "or", "not", "to", "the", "of", "with", "in", "for", "by"]);
export const searchWords = (q) => [...new Set((String(q || "").replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) || []).map((w) => w.toLowerCase()).filter((w) => !FILLER.has(w)))].slice(0, 10);
const either = (w) => (w.length < 4 ? w : `(${w} OR brands:*${w.slice(1)}* OR brands:*${w.slice(1).toUpperCase()}*)`);
export async function searchFoods(q) {
  const words = searchWords(q);
  if (!words.length) return [];
  const find = async (query, size) => ((await ask(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&langs=en&page_size=${size}&fields=${OFF_FIELDS}`))?.hits || []).map((h) => offShape(h, cleanCode(h.code)));
  let hits = await find(words.map(either).join(" AND "), 30);
  // Nothing has every word: take whatever has most of them, best match first.
  if (!hits.length && words.length > 1) {
    const score = (x) => { const t = plain(`${x.brand} ${x.name}`); return words.filter((w) => t.includes(plain(w))).length; };
    const enough = Math.max(1, Math.ceil(words.length / 2));
    hits = (await find(words.map(either).join(" OR "), 100)).map((x) => [score(x), x]).filter(([s]) => s >= enough).sort((a, b) => b[0] - a[0]).map(([, x]) => x).slice(0, 12);
  }
  const seen = new Set();
  return hits.filter((x) => {
    const k = `${x.brand}|${x.name}`.toLowerCase();
    return x.name && !seen.has(k) && seen.add(k);
  }).sort((x, y) => (y.nutrients.calories != null) - (x.nutrients.calories != null)).slice(0, 12);
}

// Shop listings read "LARABAR, CARROT CAKE 1.6 OZ (Pack of 12)". This leaves
// the food: "Carrot Cake".
const SIZE = /\b\d+(?:[.,/]\d+)?\s*-?\s*(?:fl\.?\s*oz|oz|ounces?|grams?|g|kg|mg|lbs?|pounds?|ml|l|lit(?:er|re)s?|ct|count|packs?|pk|pieces?|pcs|bottles?|cans?|bags?|boxes|box|bars?|servings?)\b\.?/gi;
export function foodName({ title, brand }) {
  let s = tidy(title).replace(/\b(?:pack|case|box|set) of \d+\b/gi, " ").replace(SIZE, " ").replace(/\b(?:shelf[- ]stable|(?:family|value|party|king|snack) size)\b/gi, " ").replace(/\(\s*[-,]*\s*\)|\[\s*\]/g, " ");
  if (brand && plain(s).startsWith(plain(brand)) && s.length > brand.length + 2) s = s.slice(brand.length);
  s = tidy(s.replace(/\s+([,.;])/g, "$1").replace(/(?:\s*[,;|]\s*)+/g, ", ")).replace(/^[\s,.;:|–-]+|[\s,.;:|–-]+$/g, "");
  if (s.length > 3 && s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|[\s(-])\p{L}/gu, (m) => m.toUpperCase());
  return s || tidy(title);
}
// Asks our own helper (api/barcode.js) about a barcode the databases didn't
// know. { product } if USDA has it, { item: { title, brand } } if it's only
// known by name, or nothing. Throws if it couldn't check.
export async function identify(code, token) {
  const r = await ask(`/api/barcode?code=${code}`, 15000, { authorization: `Bearer ${token}` });
  return { product: r?.product || null, item: r?.item?.title ? r.item : null };
}

const USDA_IDS = { 1008: "calories", 1003: "protein", 1005: "carbs", 1004: "fat", 1079: "fiber", 2000: "sugar", 1235: "addedSugar", 1258: "satFat", 1257: "transFat", 1253: "cholesterolMg", 1093: "sodiumMg", 1092: "potassiumMg", 1087: "calciumMg", 1089: "ironMg", 1090: "magnesiumMg", 1095: "zincMg", 1162: "vitaminCMg", 1106: "vitaminAUg", 1114: "vitaminDUg", 1178: "b12Ug", 1177: "folateUg" };
// "0.5 cup (130 g)": what they call a serving, and what it weighs.
const usdaServing = (p) => {
  const unit = /^(g|grm|gm)$/i.test(p.servingSizeUnit || "") ? "g" : /^(ml|mlt)$/i.test(p.servingSizeUnit || "") ? "ml" : "";
  const size = p.servingSize > 0 && unit ? `${Math.round(p.servingSize * 10) / 10} ${unit}` : "", said = tidy(p.householdServingFullText);
  return said && size && !/\d\s*(g|ml)\b/i.test(said) ? `${said} (${size})` : said || size;
};
export async function fromUsda(code, key) {
  const r = await ask(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${gtin14(code)}&dataType=Branded&pageSize=5`);
  const p = (r?.foods || []).find((f) => same(f.gtinUpc, code));
  if (!p) return null;
  return {
    source: "USDA FoodData Central", link: `https://fdc.nal.usda.gov/food-details/${p.fdcId}/nutrients`, barcode: code, kind: "food",
    name: tidy(p.description), brand: tidy(p.brandName || p.brandOwner), serving: usdaServing(p), per: "100 g",
    nutrients: only(Object.fromEntries((p.foodNutrients || []).filter((x) => USDA_IDS[x.nutrientId]).map((x) => [USDA_IDS[x.nutrientId], num(x.value)]))),
    contents: [], ingredients: tidy(p.ingredients), allergens: [],
  };
}

const NIH = "https://api.ods.od.nih.gov/dsld/v9/";
// "Vitamin B12" on a label is often "(as Methylcobalamin)": that form is kept.
const formsOf = (i) => (i.forms || []).map((f) => tidy(f.name)).filter(Boolean).join(", ").slice(0, 200);
const nihRow = (i, parent) => { const q = i.quantity?.[0]; return { name: tidy(i.name), amount: num(q?.quantity), unit: /^np$/i.test(q?.unit || "") ? "" : tidy(q?.unit), in: parent, form: formsOf(i) }; };
// "Contains soy ingredients", "Produced on equipment that also processes milk".
const allergyLines = (l) => (l.statements || []).filter((s) => /allerg/i.test(s.type || "")).flatMap((s) => String(s.notes || "").split(/[\r\n]+/)).map((t) => tidy(t).replace(/\.+$/, "")).filter((t) => /contain|produced|processe|manufactured|made (?:in|on)|equipment|facility/i.test(t));
function nihShape(l, code) {
  const s = l.servingSizes?.[0], others = (l.otheringredients?.ingredients || []).filter((i) => tidy(i.name)).map((i) => { const f = formsOf(i); return tidy(i.name) + (f ? ` (${f})` : ""); }).join(", ");
  return {
    source: "NIH supplement labels", link: `https://dsld.od.nih.gov/label/${l.id}`, barcode: code, kind: "supplement",
    name: tidy(l.fullName), brand: tidy(l.brandName), serving: s ? servingText(s.minQuantity, s.unit) : "", per: "serving",
    nutrients: {},
    contents: (l.ingredientRows || []).flatMap((i) => [nihRow(i, ""), ...(i.nestedRows || []).map((n) => nihRow(n, tidy(i.name)))]).filter((i) => i.name),
    ingredients: [others, ...allergyLines(l)].filter(Boolean).join(". ").slice(0, 6000), allergens: [], offMarket: !!l.offMarket,
  };
}
// Search supplement labels by name. Gives names only; nihLabel reads one.
export async function searchSupplements(q) {
  const words = searchWords(q);
  if (!words.length) return [];
  const r = await ask(`${NIH}search-filter?q=${encodeURIComponent(words.join(" "))}&size=25`), seen = new Set();
  return (r?.hits || []).map((h) => ({ nihId: h._id, name: tidy(h._source?.fullName), brand: tidy(h._source?.brandName), serving: (h._source?.netContents || []).slice(0, 1).map((n) => servingText(n.quantity, n.unit)).join(""), offMarket: !!h._source?.offMarket, contents: [], nutrients: {} }))
    .filter((x) => { const k = `${x.brand}|${x.name}|${x.serving}`.toLowerCase(); return x.name && !seen.has(k) && seen.add(k); })
    // Their order counts the small print too. What's in the name or brand first.
    .map((x) => { const t = plain(`${x.brand} ${x.name}`); return [words.filter((w) => t.includes(plain(w))).length, x]; })
    .sort(([a, x], [b, y]) => b - a || x.offMarket - y.offMarket).map(([, x]) => x).slice(0, 12);
}
export async function nihLabel(id) { const l = await ask(`${NIH}label/${encodeURIComponent(id)}`); return l ? nihShape(l, cleanCode(l.upcSku)) : null; }

export async function fromNih(code) {
  const r = await ask(`${NIH}search-filter?q=${code.length === 13 && code[0] === "0" ? code.slice(1) : code}&size=5`);
  const labels = (await Promise.all((r?.hits || []).map((h) => ask(`${NIH}label/${h._id}`)))).filter((l) => l && same(l.upcSku, code));
  if (!labels.length) return null;
  // The same barcode can have several labels over the years: newest still sold first.
  return nihShape(labels.sort((a, b) => (a.offMarket ? 1 : 0) - (b.offMarket ? 1 : 0) || String(b.entryDate).localeCompare(String(a.entryDate)))[0], code);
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
