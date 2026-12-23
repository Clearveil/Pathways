import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Modal from "./Modal.jsx";
import { uid, now } from "../lib/utils.js";
import { fromOpenFoodFacts, lookup, searchFoods, searchSupplements, nihLabel, identify, foodName } from "../lib/products.js";
import { asSupplement, guessServings, labelRows, rowAmount } from "../lib/supplements.js";
import { doseLabel } from "../lib/dose.js";
import { store } from "../lib/store.js";
import { checkProduct, needsReading, readAgain } from "../lib/sensitivities.js";
import { SensitivityCheck } from "./Sensitivities.jsx";
import { NUTRIENTS, activeProducts, productByCode, fullName, gramsIn, looksOff, perServing, portionOfProduct, showAmount } from "../lib/nutrition.js";

const Scanner = lazy(() => import("./Scanner.jsx"));   // only loaded when someone scans

// Detailed food tracking: find a food by barcode, by name or among the ones
// used before, or type it in. Then how much, and onto the day. Nothing is
// saved until "Log it". Simple mode never opens this.

const FORM = ["calories", "protein", "carbs", "fat", "fiber", "sugar", "sodiumMg"].map((k) => NUTRIENTS.find((n) => n.key === k));
const blank = (codes = [], name = "") => ({ id: "", name, brand: "", codes, serving: "", servingGrams: null, per: "serving", nutrients: {}, ingredients: "", allergens: [], source: "", sourceLink: "", archivedAt: "" });
const fromFound = (p, codes) => ({ ...blank([...new Set([p.barcode, ...codes].filter(Boolean))], p.name), brand: p.brand, serving: p.serving, servingGrams: gramsIn(p.serving), per: "100 g", nutrients: p.nutrients, ingredients: p.ingredients, allergens: p.allergens, source: p.source, sourceLink: p.link, ...(p.kind === "supplement" && { kind: "supplement", per: "serving", contents: p.contents, offMarket: p.offMarket }) });

// Calories are off unless asked for (showCalories). They're still saved
// quietly, so turning them on later has something to show.
//
// It does three jobs:
//   the Day view     log a food or drink            onLog, onLogText, names
//                    (or just type it: name and when, or name and size)
//   the Index        pick what to add               index, onPick, onLogText
//   "Scan to match"  link an Index item to its      index, item, onPick, onUnmatch
//                    exact product
// `kind` is food, drink or supplement. Supplements come from label databases
// and keep their label; they never mix with foods.
export default function FoodFinder({ data, showCalories, kind = "food", index, item, start = "home", names, onLog, onLogText, onPick, onUnmatch, onClose }) {
  const supp = kind === "supplement", thing = supp ? "supplement" : kind;
  const [step, setStep] = useState(start);       // home | quick | scan | wait | pick | missing | results | form
  const [q, setQ] = useState(item?.name || "");
  const [p, setP] = useState(null);               // the product being logged (id "" until saved)
  const [missing, setMissing] = useState(null);   // { code, checked, supplement }
  const [results, setResults] = useState([]);
  const [guess, setGuess] = useState(null);       // { name, brand, supplement }: what a barcode the databases don't have seems to be
  const [note, setNote] = useState("");           // what's happening while it's looking
  const [err, setErr] = useState("");
  const pending = useRef([]);                     // codes on the thing just scanned that didn't lead anywhere
  const turn = useRef(0);                         // ignore answers that arrive after moving on
  const go = (s) => { turn.current += 1; setErr(""); setNote(""); if (s === "home" || s === "scan") setGuess(null); setStep(s); };
  // A new scan is a new thing: codes from the last one must not stick to it.
  const scan = () => { pending.current = []; go("scan"); };
  useEffect(() => () => { turn.current = -1; }, []);

  // Used most recently first, then newest.
  const used = {};
  data.entries.forEach((e) => [...(e.extras || []), ...(e.drinks || [])].forEach((x) => { if (x.productId && e.date > (used[x.productId] || "")) used[x.productId] = e.date; }));
  const term = q.trim().toLowerCase();
  const saved = activeProducts(data, supp ? "supplement" : "food").filter((x) => !term || `${x.brand} ${x.name}`.toLowerCase().includes(term))
    .sort((a, b) => (used[b.id] || "").localeCompare(used[a.id] || "") || b.createdAt.localeCompare(a.createdAt)).slice(0, term ? 8 : 5);

  // A product, plus any codes that were scanned on the way to it, so the
  // same sticker or barcode goes straight there next time.
  const choose = async (x) => {
    // Picked from the Index a second time: the one already saved, not a copy.
    const had = index && !x.id && x.sourceLink ? activeProducts(data, supp ? "supplement" : "food").find((y) => y.sourceLink === x.sourceLink) : null, found = had || (supp ? asSupplement(x) : x);
    let y = found;
    // Saved with less than its full label: read it again so it can be checked.
    if (y.id && needsReading(y)) { go("wait"); const t = turn.current; y = await readAgain(y).catch(() => y); if (t !== turn.current) return; }
    setP({ ...y, codes: [...new Set([...y.codes, ...x.codes, ...pending.current])].slice(0, 20) }); go("pick");
  };
  const find = supp ? searchSupplements : searchFoods;
  const savedByCode = (code) => productByCode(data, code, supp ? "supplement" : "food");
  const onCode = async (code) => {
    const mine = savedByCode(code);
    if (mine) return choose(mine);
    go("wait"); const t = turn.current;
    const r = await lookup(code, { food: !supp });
    if (t !== turn.current) return;
    if (r.product?.name && (supp || r.product.kind === "food")) return choose(fromFound(r.product, [code]));
    const supplement = !supp && r.product?.kind === "supplement" ? r.product : null;
    const none = (known) => { setMissing({ code, checked: r.checked, supplement }); setQ(known?.name || ""); go("missing"); };
    if (supplement) return none();
    pending.current = [...new Set([...pending.current, code])];
    if (r.sources.every((s) => s.answer === "failed")) return none();   // most likely offline
    // Not in the food databases: find out what it is, then look for it by
    // name. A name is only a lead, so the person always picks the match.
    setNote(`Not in the ${thing === "supplement" ? "supplement" : "food"} databases. Finding out what it is…`);
    let known = null;
    try {
      const x = await identify(code, await store.token());
      if (t !== turn.current) return;
      if (x.product?.name) return choose(fromFound(x.product, [code]));
      if (x.item) known = { name: foodName(x.item), brand: x.item.brand, supplement: x.item.supplement };
    } catch (e) { if (t !== turn.current) return; }
    if (!known) return none();
    setGuess(known); setNote(`It looks like ${known.name}. Looking for its ${supp ? "label" : "nutrition"}…`);
    const found = await find(`${known.brand} ${known.name}`).catch(() => null);
    if (t !== turn.current) return;
    if (!found?.length) { setGuess({ ...known, unsure: !found || !r.checked }); return none(known); }
    setQ(known.name); setResults(found); go("results");
  };
  const onSticker = (code) => {
    const mine = savedByCode(code);
    if (mine) return choose(mine);
    if (!pending.current.includes(code)) pending.current = [...pending.current, code];
  };
  const search = async (e) => {
    e?.preventDefault();
    if (!term) return;
    go("wait"); const t = turn.current;
    try { const r = await find(q.trim()); if (t !== turn.current) return; setResults(r); go("results"); }
    catch (x) { if (t !== turn.current) return; go("home"); setErr(`Couldn't search: ${x.message}. ${onLogText ? `You can still ${index ? "add" : "log"} it as typed.` : "Try again in a bit."}`); }
  };
  // A supplement search gives names. The label is read once one is picked.
  const pickFound = async (x) => {
    go("wait"); const t = turn.current;
    // A search leaves allergens out. The full record has them.
    if (!x.nihId) { const full = x.barcode ? await fromOpenFoodFacts(x.barcode).catch(() => null) : null; if (t !== turn.current) return; return choose(fromFound({ ...x, ...(full && { ingredients: full.ingredients || x.ingredients, allergens: full.allergens }) }, [])); }
    try { const l = await nihLabel(x.nihId); if (t !== turn.current) return; if (!l) throw new Error("that label isn't there anymore"); choose(fromFound(l, [])); }
    catch (e) { if (t !== turn.current) return; go("results"); setErr(`Couldn't open that label: ${e.message}.`); }
  };
  const typeIn = () => { setP({ ...blank(pending.current, q.trim()), brand: guess && q.trim() === guess.name ? guess.brand : "" }); go("form"); };
  const isIt = guess && <>That barcode looks like <b>{guess.name}</b>{guess.brand && ` by ${guess.brand}`}</>;

  const searchBox = (auto) => (
    <form className="ff-search" onSubmit={search}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Or search by name" aria-label={`${thing[0].toUpperCase()}${thing.slice(1)} name`} autoFocus={auto} enterKeyHint="search" />
      <button type="submit" className="btn ghost sm" disabled={!term}>Search</button>
    </form>
  );
  const asTyped = onLogText && term && <button type="button" className="ff-row" onClick={() => onLogText(q.trim())}><span>Just {index ? "add" : "log"} “{q.trim()}”<small>{supp ? "Without its label" : index ? "Without its nutrition" : "No details, like Simple mode"}</small></span></button>;
  const TITLE = { home: item ? `Match ${item.name}` : `Add ${kind === "food" ? "food" : `a ${thing}`}`, quick: `Add ${kind === "food" ? "food" : `a ${thing}`}`, scan: item ? `Match ${item.name}` : "Scan a barcode", wait: "Looking it up", pick: item ? "Is this it?" : index ? "Add this one?" : "How much?", missing: missing?.supplement ? "That's a supplement" : guess ? (guess.unsure ? "Couldn't check" : supp ? "No label found" : "No nutrition found") : missing?.checked ? "Not found" : "Couldn't check", results: guess ? "Is it one of these?" : "Pick the closest", form: p?.id || p?.source ? "Fix the details" : "Type in its nutrition" };

  return (
    <Modal title={TITLE[step]} onClose={onClose}>
      {err && <p className="warn">{err}</p>}

      {step === "home" && <div className="ff">
        {names ? <div className="ff-ways"><button type="button" className="btn ff-main" onClick={scan}>Scan a barcode</button><button type="button" className="btn ghost ff-main" onClick={() => go("quick")}>Type it in</button></div>
          : <button type="button" className="btn ff-main" onClick={scan}>Scan a barcode</button>}
        {searchBox(false)}
        {asTyped}
        {saved.length > 0 && <><span className="ff-label">{term ? "Yours" : "Recent"}</span>{saved.map((x) => <Row key={x.id} x={x} cals={showCalories} onClick={() => choose(x)} />)}</>}
        {!supp && <button type="button" className="ht-link ff-type" onClick={typeIn}>Type in a {thing} with its nutrition</button>}
        {onUnmatch && <button type="button" className="ht-link ff-type" onClick={onUnmatch}>Stop matching it to a product</button>}
      </div>}

      {step === "quick" && <Quick drink={kind === "drink"} names={names} start={q.trim()} onLog={onLogText} onBack={() => go("home")} />}

      {step === "scan" && <div className="ff">
        <Suspense fallback={<p className="hint">Starting…</p>}><Scanner onCode={onCode} onSticker={onSticker} /></Suspense>
        <button type="button" className="btn ghost sm" onClick={() => go("home")}>Search by name instead</button>
      </div>}

      {step === "wait" && <div className="ff"><p className="hint" role="status">{note || "One moment…"}</p><button type="button" className="btn ghost sm" onClick={() => go("home")}>Cancel</button></div>}

      {step === "missing" && <div className="ff">
        <p style={{ margin: 0 }}>{missing.supplement ? <><b>{fullName(missing.supplement)}</b> belongs in your Index. Open the Index and scan it under Supplements.</>
          : guess ? <>{isIt}, but {guess.unsure ? "the search didn't answer. Try again in a bit" : supp ? "no database had its label. Searching with fewer words sometimes finds it" : "no database had its nutrition. Type it in from the label once and it'll be saved for next time"}.{!supp && guess.supplement && " If it's a supplement, it belongs in your Index."}</>
          : supp ? (missing.checked ? "That barcode isn't in the supplement databases. Try searching for it by name." : "The supplement databases didn't answer, so it may still be there. Try again in a bit, or search by name.")
          : missing.checked ? "That barcode isn't in the food databases. Search for it by name, or type it in once and it'll be saved for next time."
            : "The food databases didn't answer, so it may still be there. Try again in a bit, or type it in."}</p>
        {!missing.supplement && searchBox(true)}
        {!missing.supplement && asTyped}
        <div className="day-actions">
          {!missing.supplement && !supp && <button type="button" className="btn sm" onClick={typeIn}>Type in its nutrition</button>}
          <button type="button" className="btn ghost sm" onClick={scan}>Scan again</button>
        </div>
      </div>}

      {step === "results" && <div className="ff">
        {guess && <p style={{ margin: 0 }}>{isIt}. Pick it only if it's the same one, since flavors and sizes can differ. It'll be remembered for next time.{!supp && guess.supplement && " If it's a supplement, it belongs in your Index."}</p>}
        {searchBox(false)}
        {!results.length && <p className="hint" style={{ margin: 0 }}>Nothing found. Fewer words sometimes helps.</p>}
        {results.map((x, k) => <Row key={k} x={x} cals={showCalories} onClick={() => pickFound(x)} />)}
        {supp ? asTyped : <button type="button" className="ht-link ff-type" onClick={typeIn}>None of these: type in its nutrition</button>}
        {results.length > 0 && <p className="hint ff-credit">{supp ? "NIH supplement labels" : "© Open Food Facts contributors"}</p>}
      </div>}

      {step === "pick" && index && <Choose key={p.id || p.sourceLink || p.name} data={data} p={p} item={item} cals={showCalories} onEdit={supp ? null : () => go("form")} onPick={(match) => onPick({ ...p, id: p.id || uid(), createdAt: p.createdAt || now(), updatedAt: now() }, match)} />}
      {step === "pick" && !index && <Pick data={data} p={p} drink={kind === "drink"} cals={showCalories} onEdit={() => go("form")} onLog={onLog} />}
      {step === "form" && <ProductForm start={p} cals={showCalories} onCancel={() => (p.name && (p.id || p.source) ? go("pick") : go("home"))} onDone={(x) => { setP(x); go("pick"); }} />}
    </Modal>
  );
}

const Row = ({ x, cals, onClick }) => {
  const one = perServing(x), cal = cals ? (one || x.nutrients).calories : null;
  return <button type="button" className="ff-row" onClick={onClick}>
    <span>{x.name}<small>{[x.brand, x.serving, x.offMarket && "no longer sold"].filter(Boolean).join(" · ") || "No serving listed"}</small></span>
    {cal != null && <small>{Math.round(cal)} cal per {one ? "serving" : x.per}</small>}
  </button>;
};

// A first guess only, one tap to change. 100 ml or more is likely a drink;
// a spoonful of sauce is also listed in ml.
export const drinkSized = (s) => Number(/(\d+(?:\.\d+)?)\s*ml\b/i.exec(s)?.[1]) >= 100 || /\d\s*fl\.?\s*oz\b|\bbottle\b/i.test(s);

// "Your dose is 1 serving." Worked out from the label where it can be; the
// person has the last word. Used here and in the Index form.
export function DoseServings({ product, dose, servings, onChange }) {
  const n = Math.round(servings * 100) / 100, step = (by) => onChange(Math.min(50, Math.max(0.5, Math.round((n + by) * 2) / 2)));
  return (
    <div className="ff-dose">
      <span>{dose ? <>Your dose, {dose}, is</> : "Each time you take it, that's"}<small>1 serving is {product.serving || "whatever the label calls one"}</small></span>
      <span className="dose-ctl"><button type="button" onClick={() => step(-0.5)} disabled={n <= 0.5} aria-label="Fewer servings">−</button><span className="amt">{n} serving{n === 1 ? "" : "s"}</span><button type="button" onClick={() => step(0.5)} aria-label="More servings">+</button></span>
    </div>
  );
}

// For the Index: check it's the right one. No amounts to log here.
function Choose({ data, p, item, cals, onEdit, onPick }) {
  const supp = p.kind === "supplement", rows = supp ? labelRows(p, cals) : [];
  const guess = supp && item ? guessServings(p, item.name, item.doseAmount, item.doseUnit) : null;
  const [n, setN] = useState(guess ?? 1);
  const one = perServing(p), nut = one || p.nutrients, facts = NUTRIENTS.filter((x) => x.main && (cals || x.key !== "calories"));
  return (
    <div className="ff">
      <div><b className="ff-name">{p.name}</b>{p.brand && <span className="hint"> · {p.brand}</span>}</div>
      <SensitivityCheck data={data} product={p} />
      {supp ? <>
        <span className="ff-label">In {p.serving || "one serving"}</span>
        {rows.length ? <ul className="ff-rows">{rows.map((r, k) => <li key={k} className={r.in ? "in" : ""}><span>{r.name}{r.form && <small> as {r.form}</small>}</span><span>{rowAmount(r)}</span></li>)}</ul> : <p className="hint ff-tight">No amounts are listed for this one, so it can't be counted.</p>}
        {p.ingredients && <details className="ff-more"><summary>Other ingredients</summary><p className="hint">{p.ingredients}</p></details>}
        {p.offMarket && <p className="hint ff-tight">This label is marked as no longer sold. Check it against your bottle.</p>}
        {item && rows.length > 0 && <>
          <DoseServings product={p} dose={doseLabel({ ...item, doseNote: "" })} servings={n} onChange={setN} />
          {guess == null && <p className="hint ff-tight">The label can't settle this one, so check it: how many servings do you take?</p>}
        </>}
      </> : <>
        <div className="ff-facts">{facts.map((x) => <span key={x.key}><small>{x.label}</small><b>{showAmount(nut[x.key], x.unit)}</b></span>)}</div>
        <p className="hint ff-tight">{one ? `Per serving${p.serving ? `: ${p.serving}` : ""}` : `Per ${p.per}`}</p>
        {p.ingredients && <details className="ff-more"><summary>Ingredients</summary><p className="hint">{p.ingredients}</p>{p.allergens.length > 0 && <p className="hint">Allergens listed: {p.allergens.join(", ")}</p>}</details>}
      </>}
      <button type="button" className="btn ff-main" onClick={() => onPick({ servings: n })}>{item ? "Match it" : "Use this one"}</button>
      <div className="ff-foot">{onEdit ? <button type="button" className="ht-link" onClick={onEdit}>Something wrong? Fix it</button> : <span />}
        {p.source && <span className="hint">{p.sourceLink ? <a href={p.sourceLink} target="_blank" rel="noreferrer">{p.source === "Open Food Facts" ? "© Open Food Facts contributors" : p.source}</a> : p.source}</span>}</div>
    </div>
  );
}

// Just the name, the way Simple mode does it. No nutrition, no lookup.
function Quick({ drink, names, start, onLog, onBack }) {
  const [name, setName] = useState(start), [more, setMore] = useState("");
  const pickName = (v) => { setName(v); const hit = names.find((x) => x.name.toLowerCase() === v.trim().toLowerCase()); if (drink && !more && hit?.size) setMore(hit.size); };
  return (
    <form className="ff" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onLog(name.trim(), more.trim()); }}>
      <label className="ht-field">{drink ? "What you drank" : "What you ate"}<input list="ff-names" value={name} onChange={(e) => pickName(e.target.value)} placeholder={drink ? "Water, coffee, kombucha" : "Eggs, white rice"} autoFocus /></label>
      <datalist id="ff-names">{names.map((x) => <option key={x.id} value={x.name} />)}</datalist>
      <label className="ht-field">{drink ? "Size (optional)" : "When (optional)"}<input value={more} onChange={(e) => setMore(e.target.value)} placeholder={drink ? "16 oz" : "Lunch"} maxLength={40} /></label>
      <button type="submit" className="btn ff-main" disabled={!name.trim()}>Log it</button>
      <button type="button" className="ht-link ff-type" onClick={onBack}>Back</button>
    </form>
  );
}

// What it is, how much of it, and which list it goes on.
function Pick({ data, p, drink, cals, onEdit, onLog }) {
  const [unit, setUnit] = useState("servings"), [n, setN] = useState(1), [grams, setGrams] = useState(p.servingGrams ? String(p.servingGrams) : "100");
  const [as, setAs] = useState(drink || drinkSized(p.serving) ? "drink" : "food"), [meal, setMeal] = useState("");
  const g = Number(grams), okAmount = unit === "servings" || (g > 0 && g <= 10000);
  const { portion, nut } = portionOfProduct(p, unit === "servings" ? { servings: n } : { grams: okAmount ? g : 0 });
  const listed = Object.keys(p.nutrients).length > 0, none = !Object.keys(nut).length, more = NUTRIENTS.filter((x) => !x.main && nut[x.key] != null);
  const log = () => {
    const id = p.id || uid(), name = fullName(p);
    const product = { ...p, id, createdAt: p.createdAt || now(), updatedAt: now() };
    onLog({ product, as, item: as === "drink" ? { name, size: portion.label, productId: id, portion, nut } : { items: name, meal: meal.trim() || "meal", productId: id, portion, nut } });
  };
  return (
    <div className="ff">
      <div><b className="ff-name">{p.name}</b>{p.brand && <span className="hint"> · {p.brand}</span>}</div>
      <SensitivityCheck data={data} product={p} />
      <div className="ff-amount">
        <div className="seg" role="group" aria-label="Measure in"><button type="button" className={unit === "servings" ? "on" : ""} aria-pressed={unit === "servings"} onClick={() => setUnit("servings")}>Servings</button><button type="button" className={unit === "grams" ? "on" : ""} aria-pressed={unit === "grams"} onClick={() => setUnit("grams")}>Grams</button></div>
        {unit === "servings" ? <span className="dose-ctl"><button type="button" onClick={() => setN((x) => Math.max(0.5, x - 0.5))} disabled={n <= 0.5} aria-label="Less">−</button><span className="amt" style={{ minWidth: 34 }}>{n}</span><button type="button" onClick={() => setN((x) => Math.min(50, x + 0.5))} aria-label="More">+</button></span>
          : <input type="number" inputMode="decimal" min="0" step="any" value={grams} onChange={(e) => setGrams(e.target.value)} aria-label="Grams" className="ff-grams" />}
      </div>
      {unit === "servings" && <p className="hint ff-tight">1 serving is {p.serving || (p.servingGrams ? `${p.servingGrams} g` : "whatever you call one; its size isn't listed")}</p>}
      <div className="ff-facts">{NUTRIENTS.filter((x) => x.main && (cals || x.key !== "calories")).map((x) => <span key={x.key}><small>{x.label}</small><b>{showAmount(nut[x.key], x.unit)}</b></span>)}</div>
      {none && <p className="hint ff-tight">{!listed ? "No nutrition listed for this one. You can log it anyway." : unit === "servings" ? "Nobody listed what a serving weighs, so switch to grams to see its nutrition. You can log it either way." : "Its nutrition is per serving and nobody listed what one weighs, so use servings to see it."}</p>}
      {looksOff(cals ? p : { ...p, nutrients: { ...p.nutrients, calories: undefined } }) && <p className="warn ff-tight">These numbers don't add up. Check them against the package.</p>}
      {(more.length > 0 || p.ingredients) && <details className="ff-more"><summary>More</summary>
        {more.length > 0 && <ul>{more.map((x) => <li key={x.key}><span>{x.label}</span><span>{showAmount(nut[x.key], x.unit)}</span></li>)}</ul>}
        {p.ingredients && <p className="hint">Ingredients: {p.ingredients}</p>}
        {p.allergens.length > 0 && <p className="hint">Allergens listed: {p.allergens.join(", ")}</p>}
      </details>}
      <div className="ff-as">
        <div className="seg" role="group" aria-label="Log it as"><button type="button" className={as === "food" ? "on" : ""} aria-pressed={as === "food"} onClick={() => setAs("food")}>Food</button><button type="button" className={as === "drink" ? "on" : ""} aria-pressed={as === "drink"} onClick={() => setAs("drink")}>Drink</button></div>
        {as === "food" && <input value={meal} onChange={(e) => setMeal(e.target.value)} placeholder="When? (optional)" aria-label="When" maxLength={40} />}
      </div>
      <button type="button" className="btn ff-main" onClick={log} disabled={!okAmount}>{checkProduct(data, p).hits.length ? "Log it anyway" : "Log it"}</button>
      <div className="ff-foot"><button type="button" className="ht-link" onClick={onEdit}>Something wrong? Fix it</button>
        {p.source && <span className="hint">{p.sourceLink ? <a href={p.sourceLink} target="_blank" rel="noreferrer">{p.source === "Open Food Facts" ? "© Open Food Facts contributors" : p.source}</a> : p.source}</span>}</div>
    </div>
  );
}

// Labels give nutrition per serving, so that's how it's typed. Only the name
// is needed. A box left empty means "not known", never 0.
function ProductForm({ start, cals, onCancel, onDone }) {
  const boxes = FORM.filter((x) => cals || x.key !== "calories");
  const asServing = perServing(start), basis = asServing ? "serving" : "100 g", from = asServing || start.nutrients;
  const [f, setF] = useState({ name: start.name, brand: start.brand, serving: start.serving, grams: start.servingGrams ? String(start.servingGrams) : "", ingredients: start.ingredients });
  const [n, setN] = useState(Object.fromEntries(FORM.map((x) => [x.key, from[x.key] != null ? String(from[x.key]) : ""])));
  const [err, setErr] = useState("");
  const set = (k) => (e) => { const v = e.target.value; setErr(""); setF((x) => ({ ...x, [k]: v })); };
  const done = (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr("Give it a name first.");
    const nutrients = { ...from };
    for (const x of boxes) { const v = n[x.key].trim(); if (!v) { delete nutrients[x.key]; continue; } const num = Number(v); if (!(num >= 0 && num <= 1000000)) return setErr(`${x.label} needs to be a number.`); nutrients[x.key] = num; }
    const g = f.grams.trim() ? Number(f.grams) : gramsIn(f.serving);
    if (f.grams.trim() && !(g > 0 && g <= 10000)) return setErr("The serving weight needs to be a number of grams.");
    onDone({ ...start, name: f.name.trim().slice(0, 160), brand: f.brand.trim().slice(0, 120), serving: f.serving.trim().slice(0, 80), servingGrams: g || null, per: basis, nutrients, ingredients: f.ingredients.trim().slice(0, 6000), source: start.source && !/edited/.test(start.source) ? `${start.source}, edited` : start.source });
  };
  return (
    <form className="ff" onSubmit={done}>
      <label className="ht-field">Name<input value={f.name} onChange={set("name")} maxLength={160} autoFocus={!start.name} placeholder="Peanut butter" /></label>
      <label className="ht-field">Brand <span className="hint">Optional</span><input value={f.brand} onChange={set("brand")} maxLength={120} /></label>
      <div className="ff-two">
        <label className="ht-field">One serving is<input value={f.serving} onChange={set("serving")} maxLength={80} placeholder="2 tbsp (32 g)" /></label>
        <label className="ht-field">In grams<input type="number" inputMode="decimal" min="0" step="any" value={f.grams} onChange={set("grams")} placeholder={gramsIn(f.serving) ? String(gramsIn(f.serving)) : ""} /></label>
      </div>
      <span className="ff-label">Nutrition per {basis === "serving" ? "serving" : "100 g"}</span>
      <p className="hint ff-tight">Fill in what you want. Empty means not known, not zero.</p>
      <div className="ff-nums">{boxes.map((x) => <label key={x.key} className="ht-field">{x.label}{x.unit && ` (${x.unit})`}<input type="number" inputMode="decimal" min="0" step="any" value={n[x.key]} onChange={(e) => { const v = e.target.value; setErr(""); setN((o) => ({ ...o, [x.key]: v })); }} /></label>)}</div>
      <label className="ht-field">Ingredients <span className="hint">Optional</span><textarea value={f.ingredients} onChange={set("ingredients")} rows={3} maxLength={6000} /></label>
      {err && <p className="warn">{err}</p>}
      <div className="day-actions"><button type="submit" className="btn sm">Next</button><button type="button" className="ht-link" onClick={onCancel}>Back</button></div>
    </form>
  );
}
