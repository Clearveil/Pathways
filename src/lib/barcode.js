// Reads product barcodes from camera frames, on the device. iPhones have no
// built-in reader for web apps, so this brings its own (zxing-wasm). It's
// served from this site, not the library's default CDN, and only downloaded
// when someone opens the scanner. No image ever leaves the phone.
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { cleanCode } from "./products.js";

let ready = null;
export function loadReader() {
  if (!ready) {
    ready = import("zxing-wasm/reader").then(async (m) => {
      await m.prepareZXingModule({ overrides: { locateFile: (p, base) => (p.endsWith(".wasm") ? wasmUrl : base + p) }, fireImmediately: true });
      return m;
    });
    ready.catch(() => { ready = null; });   // a dropped connection: allow another try
  }
  return ready;
}

const STORE = ["EAN13", "EAN8", "UPCA", "UPCE"];
const OPTIONS = { formats: [...STORE, "Code128"], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 4 };

// Things shipped by Amazon often carry its own warehouse sticker (X00...,
// or an Amazon item number, B0...), sometimes stuck over the store barcode.
// It only means something inside Amazon, so it can't be looked up; knowing
// it's there lets the scanner say so instead of seeming broken.
const AMAZON = /^(X0|B0)[0-9A-Z]{8}$/;

// One frame in. { code } is a checked store barcode, or "". { sticker } is
// the code on an Amazon sticker, when that's the only thing there, or "".
export async function readFrame(imageData) {
  const m = await loadReader();
  const found = (await m.readBarcodes(imageData, OPTIONS)).filter((r) => r.isValid);
  const code = found.filter((r) => r.format !== "Code128").map((r) => cleanCode(r.text)).find(Boolean) || "";
  return { code, sticker: (!code && found.find((r) => r.format === "Code128" && AMAZON.test(r.text))?.text) || "" };
}
