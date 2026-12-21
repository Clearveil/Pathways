// Saving a report as a real PDF file, made on the device.
//
// Why not just window.print(): on an iPhone, a home-screen app can't print or
// save a PDF that way at all. So the report is drawn into a hidden copy at a
// fixed page width, cut into US Letter pages at row and section boundaries
// (never through a line of text), and put into a PDF.
//
// The two libraries are only downloaded when someone actually makes a PDF,
// so they don't slow down opening the app.

const PAGE_W = 612, PAGE_H = 792, MARGIN = 36;           // US Letter, in points
const CONTENT_W = PAGE_W - 2 * MARGIN, CONTENT_H = PAGE_H - 2 * MARGIN - 14; // room for the page number

// Places a page may end: below a row, list item, finding or section.
// Headings are left out so a heading never sits alone at the bottom.
const BREAKS = ".r-head, .r-section, .r-section > :not(h2):not(h3), tr, li, .r-finding, .r-test, .r-tiles, .r-foot";

export function pageCuts(node) {
  const top = node.getBoundingClientRect().top;
  const H = node.scrollHeight, W = node.offsetWidth;
  const pageH = CONTENT_H * W / CONTENT_W;                // page height in screen pixels
  const at = (y) => Math.round(y - top);
  const cands = [...new Set([...node.querySelectorAll(BREAKS)].map((el) => at(el.getBoundingClientRect().bottom)))].sort((a, b) => a - b);
  const forced = [...node.querySelectorAll(".r-appendix")].map((el) => at(el.getBoundingClientRect().top) - 2);
  const cuts = [];
  let y = 0;
  while (y < H - 1) {
    const limit = y + pageH;
    const f = forced.find((b) => b > y + 40 && b < limit);
    let end;
    if (f) end = f;
    else if (limit >= H) end = H;
    else {
      const ok = cands.filter((b) => b > y + pageH * 0.4 && b <= limit);
      end = ok.length ? ok[ok.length - 1] : limit;
    }
    cuts.push([y, end]);
    y = end;
  }
  return { cuts, W };
}

export async function reportPDF(node, filename) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const { cuts, W } = pageCuts(node);
  const r = node.getBoundingClientRect();
  // Page position in the document. Only the vertical one is passed: the
  // hidden copy sits off to the left, and passing that breaks the drawing.
  const y0 = r.top + window.scrollY;
  // Copy only the report (and the page's styles) when drawing, not the whole app.
  const keep = new Set(["HTML", "HEAD", "BODY", "STYLE", "LINK", "META", "TITLE"]);
  const ignoreElements = (el) => !keep.has(el.tagName) && !el.contains(node) && !node.contains(el);
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  for (let k = 0; k < cuts.length; k++) {
    const [a, b] = cuts[k];
    // One page at a time keeps each image small enough for a phone to draw.
    const canvas = await html2canvas(node, { y: y0 + a, width: W, height: b - a, scale: 2, backgroundColor: "#ffffff", logging: false, ignoreElements });
    if (k) doc.addPage();
    doc.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", MARGIN, MARGIN, CONTENT_W, (b - a) * CONTENT_W / W);
    doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Page ${k + 1} of ${cuts.length}`, PAGE_W - MARGIN, PAGE_H - MARGIN + 6, { align: "right" });
  }
  return new File([doc.output("blob")], filename, { type: "application/pdf" });
}

// Phones get the share sheet (Save to Files, Mail, Messages, Print…), since a
// home-screen app on iPhone can't download files. Computers get a normal
// download. Returns "tap" when the phone wants a fresh tap before sharing.
export async function saveFile(file, title) {
  const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  if (phone && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: title || file.name }); return "shared"; }
    catch (e) {
      if (e.name === "AbortError") return "cancelled";
      if (e.name === "NotAllowedError") return "tap";
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a"); a.href = url; a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
  return "downloaded";
}
