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

const OPTIONS = { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 1 };

// One frame in, a checked barcode number out, or "" if there isn't one.
export async function readFrame(imageData) {
  const m = await loadReader();
  const [r] = await m.readBarcodes(imageData, OPTIONS);
  return r && r.isValid ? cleanCode(r.text) : "";
}
