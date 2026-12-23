// Food sensitivities: what a person avoids, checked against what a scanned
// food, drink or supplement lists. Pure functions only.
//
// data.sensitivities  [{ id, name, archivedAt, createdAt, updatedAt }]
// Foods and drinks marked "not tolerated" in the Index are checked too.
//
// It only knows what a label says. So there are three answers, kept apart:
// something matched, nothing matched, and "can't say" (no ingredients listed,
// or not in English).
// When wording is unclear it leans towards warning.
import { fullName, productById } from "./nutrition.js";
import { currentMatch } from "./supplements.js";
import { fromOpenFoodFacts, nihLabel } from "./products.js";

export const MAX_SENSITIVITIES = 60, MAX_SENSITIVITY_NAME = 60;
const str = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n).trim();
export const cleanSensitivities = (list, now) => (Array.isArray(list) ? list : [])
  .filter((s) => s && s.id && str(s.name, MAX_SENSITIVITY_NAME))
  .map((s) => ({ id: String(s.id), name: str(s.name, MAX_SENSITIVITY_NAME), archivedAt: s.archivedAt || "", createdAt: s.createdAt || now, updatedAt: s.updatedAt || now }));
export const activeSensitivities = (data) => (data.sensitivities || []).filter((s) => !s.archivedAt);

// ---- other names --------------------------------------------------------------
// Labels rarely say "dairy". They say whey or casein. `names` is what a person
// might type, `words` is what a label might say. The words are shown in the
// Index, so nobody has to guess what's being looked for.
const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
const MILK = "milk, whey, buttermilk, cream, yogurt, yoghurt, kefir, curd, cheese, cheddar, mozzarella, parmesan, ricotta, feta, milkfat, dairy";
const FISH = "fish, anchovy, cod, salmon, tuna, sardine, tilapia, haddock, pollock, halibut, trout, herring, mackerel, surimi";
const TREE = "nut, almond, almondmilk, cashew, cashewmilk, walnut, pecan, pistachio, hazelnut, filbert, macadamia, chestnut, pine nut, praline, marzipan, gianduja";
const PEANUT = "peanut, groundnut, arachis";
const WHEAT = "wheat, semolina, durum, spelt, farro, emmer, einkorn, kamut, triticale, seitan, bulgur, couscous, enriched flour, all purpose flour, graham flour";
export const GROUPS = [
  { key: "gluten", label: "Gluten", names: "gluten, celiac, coeliac", words: `gluten, ${WHEAT}, barley, rye, malt, brewers yeast` },
  { key: "wheat", label: "Wheat", names: "wheat", words: WHEAT },
  { key: "dairy", label: "Dairy", names: "dairy, milk, cow milk, cows milk, milk protein, milk product, dairy product", words: `${MILK}, butter, ghee, casein, caseinate, lactose, lactalbumin, lactoglobulin, lactoferrin, colostrum, custard` },
  { key: "lactose", label: "Lactose", names: "lactose", words: `lactose, ${MILK}, custard` },
  { key: "casein", label: "Casein", names: "casein", words: "casein, caseinate, milk, buttermilk, cream, yogurt, yoghurt, kefir, curd, cheese, cheddar, mozzarella, parmesan, ricotta, feta" },
  { key: "egg", label: "Eggs", names: "egg, egg white, egg yolk", words: "egg, albumin, albumen, ovalbumin, lysozyme, mayonnaise, meringue" },
  { key: "soy", label: "Soy", names: "soy, soya, soybean, soy bean", words: "soy, soya, soybean, soyabean, soymilk, edamame, tofu, tempeh, miso, natto, tamari, shoyu, textured vegetable protein" },
  { key: "peanut", label: "Peanuts", names: "peanut", words: PEANUT },
  { key: "treenut", label: "Tree nuts", names: "tree nut", words: TREE },
  { key: "nut", label: "Nuts", names: "nut", words: `${TREE}, ${PEANUT}` },
  { key: "fish", label: "Fish", names: "fish", words: FISH },
  { key: "shellfish", label: "Shellfish", names: "shellfish, shell fish, crustacean", words: "shellfish, shrimp, prawn, crab, lobster, crayfish, crawfish, krill, clam, mussel, oyster, scallop, squid, octopus, abalone, crustacean, mollusc, mollusk, chitosan" },
  { key: "seafood", label: "Seafood", names: "seafood", words: `seafood, ${FISH}, shellfish, shrimp, prawn, crab, lobster, crayfish, crawfish, krill, clam, mussel, oyster, scallop, squid, octopus, abalone, crustacean, mollusc, mollusk` },
  { key: "sesame", label: "Sesame", names: "sesame, sesame seed", words: "sesame, tahini, gingelly, halva, halvah" },
  { key: "corn", label: "Corn", names: "corn, maize", words: "corn, maize, cornstarch, cornflour, cornmeal, popcorn, hominy, masa, polenta, grits" },
  { key: "sulfite", label: "Sulfites", names: "sulfite, sulphite, sulfur dioxide", words: "sulfite, sulphite, bisulfite, metabisulfite, metabisulphite, sulfur dioxide, sulphur dioxide, e220, e221, e222, e223, e224, e226, e227, e228" },
  { key: "nightshade", label: "Nightshades", names: "nightshade", words: "tomato, tomatillo, potato, eggplant, aubergine, paprika, capsicum, cayenne, chili, chile, chilli, jalapeno, pimento, bell pepper, red pepper, green pepper, goji, ashwagandha" },
  { key: "msg", label: "MSG", names: "msg, monosodium glutamate, glutamate", words: "msg, glutamate, e621, yeast extract, autolyzed yeast, hydrolyzed vegetable protein, hydrolyzed soy protein" },
  { key: "sweetener", label: "Artificial sweeteners", names: "artificial sweetener", words: "artificial sweetener, sucralose, aspartame, saccharin, acesulfame, neotame, advantame, cyclamate" },
  { key: "polyol", label: "Sugar alcohols", names: "sugar alcohol, polyol", words: "sugar alcohol, xylitol, erythritol, sorbitol, maltitol, mannitol, isomalt, lactitol" },
  { key: "dye", label: "Food dyes", names: "food dye, dye, artificial color, food coloring, artificial dye, food color", words: "artificial color, artificial colour, red 40, red 3, yellow 5, yellow 6, blue 1, blue 2, green 3, allura red, tartrazine, sunset yellow, brilliant blue, erythrosine, fd c, e102, e110, e127, e129, e132, e133" },
  { key: "seedoil", label: "Seed oils", names: "seed oil", words: "seed oil, canola oil, rapeseed oil, soybean oil, sunflower oil, safflower oil, corn oil, cottonseed oil, grapeseed oil, rice bran oil" },
  { key: "caffeine", label: "Caffeine", names: "caffeine", words: "caffeine, coffee, espresso, guarana, matcha, green tea, black tea, yerba mate, kola nut" },
  { key: "methyl", label: "Methylated vitamins", names: "methylated vitamin, methylated b vitamin, methyl b vitamin, methylated b, methyl, methyl donor, methyl vitamin, methylfolate, methyl folate, l methylfolate, methylcobalamin, methyl b12, mthf", words: "methylfolate, methyltetrahydrofolate, methyltetrahydrofolic, mthf, metafolin, quatrefolic, levomefolate, levomefolic, methylcobalamin, mecobalamin, trimethylglycine, betaine anhydrous, adenosylmethionine, sam e" },
].map((g) => ({ ...g, names: list(g.names), words: list(g.words) }));
// Offered as one-tap suggestions.
export const COMMON = ["gluten", "dairy", "egg", "soy", "nut", "shellfish", "corn", "nightshade", "sulfite", "methyl"].map((k) => GROUPS.find((g) => g.key === k).label);

// Things that only sound like it: coconut milk isn't milk. Listed under the
// one word they fool, because soy milk still is soy.
const PLANTS = "coconut, almond, oat, soy, rice, cashew, hemp, macadamia, pea, flax, nut, vegan, plant based";
const plants = (what) => list(PLANTS).map((x) => `${x} ${what}`);
const DECOYS = {
  milk: [...plants("milk"), "milk thistle", "milk of magnesia"],
  cream: [...plants("cream"), "cream of tartar", "cream of coconut", "cream of rice", "cream of wheat"],
  butter: [...plants("butter"), ...list("cocoa butter, shea butter, mango butter, peanut butter, sunflower butter, seed butter, apple butter, hazelnut butter, pistachio butter, walnut butter, pecan butter, butter bean, butter lettuce")],
  cheese: plants("cheese"), yogurt: plants("yogurt"), curd: ["bean curd"], egg: ["vegan egg", "egg replacer"],
  potato: ["sweet potato"], oyster: ["oyster mushroom"], crab: ["crab apple"],
};

// ---- reading a label ----------------------------------------------------------
// Lower case, no accents, commas kept as " , " and sentence ends as " . ".
const flat = (s) => ` ${String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/(\d)[.,](?=\d)/g, "$1 ").replace(/(brewer|cow)['’]s/g, "$1s").replace(/\bno\.?\s*(?=\d)|#/g, " ")
  .replace(/[.;!?\n\r]+/g, " . ").replace(/[,()[\]{}•|/]+/g, " , ").replace(/[^a-z0-9.,]+/g, " ").replace(/\s+/g, " ").trim()} `;
const plainName = (s) => flat(s).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
const stem = (w) => (/(?:ss|us|is)$/.test(w) || w.length < 4 ? w : /ies$/.test(w) && w.length > 4 ? `${w.slice(0, -3)}y` : /(?:s|sh|ch|x|o)es$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, ""));
const singular = (name) => { const w = plainName(name).split(" "); return [...w.slice(0, -1), stem(w.at(-1))].join(" "); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const made = new Map();
const finder = (word) => {
  if (!made.has(word)) {
    const s = singular(word), end = /[^aeiou]y$/.test(s) ? `${esc(s.slice(0, -1))}(?:y|ies)` : `${esc(s)}(?:e?s)?`;
    made.set(word, { re: new RegExp(` ${end}(?= )`), decoys: (DECOYS[s] || []).map((d) => new RegExp(` ${d}(?:e?s)?(?= )`, "g")) });
  }
  return made.get(word);
};
const says = (text, word) => { const { re, decoys } = finder(word); let t = text; decoys.forEach((d) => { t = t.replace(d, " ,"); }); return re.test(t); };

const FACILITY = "(?:(?:made|produced|processed|manufactured|packaged|packed)(?: [a-z]+)? (?:in|on) (?:(?:a|an|the|same|shared|common|our|this) ){0,3}(?:facility|facilities|equipment|plant|factory|line|lines|machinery))";
const MAYBE = new RegExp(` (?:may (?:also )?contain|might contain|may be present|traces? of|shared (?:equipment|facility)|${FACILITY})(?= )`);
// Splits a label into what it has and what it may have traces of, without
// "gluten free", "non dairy" or "contains no milk".
export function readList(raw) {
  let has = "", may = "";
  flat(raw).split(" . ").forEach((part) => {
    let s = ` ${part.trim()} `.replace(/ [a-z0-9]+ free(?= )(?! range| of| from)/g, " ").replace(/ non [a-z0-9]+(?= )/g, " ")
      .replace(/ (?:free (?:of|from)|without|(?:contains|has|with) no|(?:does|do) not contain|no)(?= )[^,]*/g, " ");
    for (let m = MAYBE.exec(s); m; m = MAYBE.exec(s)) {
      const after = s.slice(m.index + m[0].length), stop = after.search(/ contains? /);
      may += ` ,${stop < 0 ? after : after.slice(0, stop + 1)}`;
      s = s.slice(0, m.index) + (stop < 0 ? " " : ` ,${after.slice(stop)}`);
    }
    has += ` ,${s}`;
  });
  return { has: `${has} `, may: `${may} ` };
}

// Volunteers enter labels in any language, whatever the record says it is.
const ENGLISH = new Set(list("sugar, salt, water, oil, flour, milk, wheat, starch, corn, natural, flavor, flavors, flavour, acid, extract, powder, organic, soy, cocoa, syrup, contains, contain, gum, vitamin, rice, oats, whey, cream, butter, eggs, egg, yeast, juice, cellulose, and, or, less, than, seeds, nuts, garlic, onion, spices, from, with"));
const OTHER = new Set(list("sucre, farine, huile, sel, eau, lait, ble, oeuf, oeufs, beurre, noix, noisettes, arome, poudre, graisse, cacahuetes, pommes, amidon, azucar, harina, aceite, sal, agua, leche, trigo, huevo, huevos, mantequilla, almidon, suero, jarabe, lecitina, almendra, almendras, soja, zucker, mehl, weizenmehl, wasser, salz, milch, weizen, magermilchpulver, vollmilchpulver, haselnusse, palmol, speisesalz, zucchero, acqua, olio, sale, burro, uova, nocciole, frumento, acucar, farinha, oleo, leite, ovos, suiker, meel, zout, melk, tarwe, tarwebloem, socker, mjolk, vetemjol, vatten, sukker, mel, vand, cukier, maka, woda, mleko, sol, de, del, la, et, und, con, y"));
export function notEnglish(raw) {
  const letters = String(raw || "").match(/\p{L}/gu)?.length || 0, words = [...new Set(flat(raw).match(/[a-z]+/g) || [])];
  if (letters > 5 && words.join("").length === 0) return true;
  if (letters > 5 && (flat(raw).match(/[a-z]/g) || []).length < letters / 2) return true;   // another alphabet
  const other = words.filter((w) => OTHER.has(w)).length, english = words.filter((w) => ENGLISH.has(w)).length;
  return other > 1 ? other > english : other === 1 && english === 0;
}

// What a name stands for: a known group, or just the words themselves.
export function lookFor(name, split = true) {
  const typed = (split ? String(name).split(/[,/()&+]/) : [String(name).replace(/\(.*?\)/g, " ")]).map(plainName).filter((x) => x.length > 1), full = new Map(typed.map((x) => [singular(x), x])), parts = [...full.keys()];
  const found = parts.map((p) => GROUPS.find((g) => g.names.includes(p)) || { key: `=${p}`, words: [full.get(p)] });
  return { key: [...new Set(found.map((g) => g.key))].sort().join("+"), words: [...new Set(found.flatMap((g) => g.words))], known: found.some((g) => g.label) };
}

// Everything to check for: the sensitivities, then foods and drinks marked
// not tolerated that aren't covered by one already.
export function watched(data) {
  const out = activeSensitivities(data).map((s) => ({ id: s.id, name: s.name, ...lookFor(s.name) })), keys = new Set(out.map((x) => x.key));
  (data.foods || []).filter((f) => !f.archivedAt && f.status === "not tolerated").forEach((f) => {
    const l = lookFor(f.name, false);
    if (!l.words.length || keys.has(l.key)) return;
    keys.add(l.key); out.push({ id: f.id, name: f.name, food: true, ...l });
  });
  return out;
}

// NIH labels saved before the exact forms were kept (Folate, but not that
// it's methylfolate). They need reading again before they can be checked.
export const nihIdOf = (p) => /^https:\/\/dsld\.od\.nih\.gov\/label\/(\d+)/.exec(p?.sourceLink || "")?.[1] || "";
export const needsForms = (p) => p?.kind === "supplement" && !!nihIdOf(p) && !(p.contents || []).some((r) => r.form !== undefined);
// A food picked from a search before full records were read, or whose list
// can't be read: its record may have an ingredient list or allergens by now.
const offCode = (p) => (p?.kind !== "supplement" && /^https:\/\/world\.openfoodfacts\.org\/product\/(\d+)/.exec(p?.sourceLink || "")?.[1]) || "";
export const needsReading = (p) => needsForms(p) || (!!offCode(p) && !(p.allergens || []).length && (!p.ingredients || notEnglish(p.ingredients)));
// Reads it again. Fills in what's missing and never touches the amounts, or
// anything typed in by hand. The same product back if nothing changed.
export async function readAgain(p) {
  if (needsForms(p)) { const l = await nihLabel(nihIdOf(p)); return l ? withForms(p, l) : p; }
  const l = await fromOpenFoodFacts(offCode(p));
  if (!l || (!l.allergens.length && (p.ingredients || !l.ingredients))) return p;
  return { ...p, ingredients: p.ingredients || l.ingredients, allergens: l.allergens };
}
export function withForms(p, label) {
  const same = label.contents.length >= p.contents.length && p.contents.every((r, k) => str(label.contents[k].name, 160) === r.name);
  return { ...p, ingredients: label.ingredients, contents: same ? p.contents.map((r, k) => ({ ...r, form: label.contents[k].form })) : label.contents };
}

// Checks one product.
//   hits    [{ id, name, food, how, words }]   how: "marked" this very product
//           is not tolerated, "has", "may" (traces), "name" (only its name says so)
//   listed  whether there was an ingredient list to check at all
//   foreign  there was one, but not in English
//   watching  how many things were looked for
export function checkProduct(data, p, watch = watched(data)) {
  const rows = (p.contents || []).filter((r) => r.form !== undefined), foreign = notEnglish(p.ingredients);
  const listed = !foreign && !needsForms(p) && !!(str(p.ingredients, 9) || rows.length);
  const label = readList([p.ingredients, (p.allergens || []).join(", "), ...(p.contents || []).flatMap((r) => [r.name, r.form])].filter(Boolean).join(" . "));
  const named = readList(`${p.name}`).has, hits = [];
  const mine = new Set([fullName(p), p.name].map((x) => x.toLowerCase()));
  const marked = (data.foods || []).find((f) => !f.archivedAt && f.status === "not tolerated" && ((p.id && f.productId === p.id) || mine.has(f.name.toLowerCase())));
  if (marked) hits.push({ id: marked.id, name: marked.name, food: true, how: "marked", words: [] });
  watch.forEach((w) => {
    if (marked && w.id === marked.id) return;
    const inside = (text) => { const all = w.words.filter((x) => says(text, x)); return all.filter((x) => !all.some((y) => y !== x && ` ${y} `.includes(` ${x} `))); };
    for (const [how, text] of [["has", label.has], ["may", label.may], ...(listed ? [] : [["name", named]])]) {
      const words = inside(text);
      if (words.length) { hits.push({ id: w.id, name: w.name, food: !!w.food, how, words }); break; }
    }
  });
  const order = { marked: 0, has: 1, name: 2, may: 3 };
  return { hits: hits.sort((a, b) => order[a.how] - order[b.how]), listed, foreign, watching: watch.length };
}

// What's in the Index already, matched to a product, that has each one:
// { watchedId: [{ name, how, words }] }, plus how many couldn't be checked.
export function indexHits(data) {
  const watch = watched(data), by = {}, unread = [];
  const items = [...(data.foods || []).filter((f) => !f.archivedAt).map((f) => [f, productById(data, f.productId)]), ...(data.interventions || []).filter((i) => !i.archivedAt && i.type === "supplement").map((i) => [i, productById(data, currentMatch(i)?.productId)])].filter(([, p]) => p);
  items.forEach(([item, p]) => {
    const r = checkProduct(data, p, watch);
    r.hits.filter((h) => h.how !== "marked" && h.id !== item.id).forEach((h) => (by[h.id] ||= []).push({ name: item.name, how: h.how, words: h.words }));
    if (!r.listed) unread.push(item.name);
  });
  return { by, unread, checked: items.length };
}

// Labels spell methylfolate a dozen ways; one plain name says it better.
export const wordText = (w) => (/^(?:methyltetrahydrofol|levomefol)/.test(w) ? "methylfolate" : /^e\d/.test(w) || ["msg", "mthf"].includes(w) ? w.toUpperCase() : w === "sam e" ? "SAM-e" : w === "fd c" ? "FD&C colors" : w === "nut" ? "nuts" : w);
export const andList = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
export const foundText = (h) => {
  const all = [...new Set(h.words.map(wordText))], w = andList([...all.slice(0, 4), ...(all.length > 4 ? [`${all.length - 4} more`] : [])]);
  return h.how === "marked" ? "you marked this one not tolerated" : h.how === "may" ? `may contain traces (${w})` : h.how === "name" ? `its name says ${w}` : `contains ${w}`;
};
export const sensitivityProblem = (name, data, exceptId) => {
  const n = singular(name);
  if (n.length < 2) return "Give it a name first.";
  return activeSensitivities(data).some((s) => s.id !== exceptId && singular(s.name) === n) ? "That one's already on your list." : "";
};
