// A small helper that runs on our server (a Vercel function), for barcodes
// the free food databases didn't know. The app calls /api/barcode?code=...
//   1. USDA FoodData Central, by barcode. Needs a free key, kept here so it
//      never ships inside the app: set FDC_API_KEY in Vercel. Skipped until then.
//   2. UPCitemdb turns the barcode into a product name, which the app then
//      searches for. Free, 100 a day and 6 a minute for everyone together.
// Only the barcode is passed on: not who asked, and not their phone's address.
// Nothing is stored. People must be signed in, so strangers can't use it up.
import { cleanCode, fromUsda } from "../src/lib/products.js";

// Public values, the same two as in .env.production (which functions can't read).
const SUPABASE = process.env.VITE_SUPABASE_URL || "https://zuivkqjyierbcaqhmuhd.supabase.co";
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_6tm7cMe8g95C_GcRWV8uBw_FGtoYbwo";

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "private, no-store" } });
const seen = new Map();   // answers while this copy of the helper stays awake, to save the daily allowance

async function signedIn(req) {
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(auth)) return false;
  const r = await fetch(`${SUPABASE}/auth/v1/user`, { headers: { apikey: KEY, authorization: auth }, signal: AbortSignal.timeout(5000) });
  return r.ok;
}
async function named(code) {
  const r = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`UPCitemdb answered ${r.status}`);
  const i = (await r.json()).items?.find((x) => String(x.title || "").trim());
  return i ? { title: String(i.title).trim().slice(0, 300), brand: String(i.brand || "").trim().slice(0, 120), supplement: /vitamin|supplement/i.test(i.category || "") } : null;
}

export async function GET(req) {
  const code = cleanCode(new URL(req.url, "http://localhost").searchParams.get("code"));
  if (!code) return reply(400, { error: "not a barcode" });
  try { if (!(await signedIn(req))) return reply(401, { error: "sign in first" }); } catch (e) { return reply(503, { error: "try again" }); }
  if (seen.has(code)) return reply(200, seen.get(code));
  let product = null, item = null, failed = 0;
  if (process.env.FDC_API_KEY) try { product = await fromUsda(code, process.env.FDC_API_KEY); } catch (e) { failed++; console.warn("USDA:", e.message); }
  if (!product) try { item = await named(code); } catch (e) { failed++; console.warn(e.message); }
  if (!product && !item && failed) return reply(503, { error: "try again" });   // "couldn't check" is not "not found"
  const out = { product, item };
  if (!failed) { if (seen.size > 500) seen.clear(); seen.set(code, out); }
  return reply(200, out);
}
