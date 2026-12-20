// Ratings: the four built in, plus up to 10 a person adds themselves
// (headache, nausea, joint pain...). Pure functions only.
//
// A person's own measures live in data.measures. Each day's numbers are in
// entry.custom as { measure id: 1..10 }, so a rename never touches history.
export const MAX_MEASURES = 10;
export const MAX_NAME = 40;

export const CORE_MEASURES = [
  { key: "energy", label: "Energy", higherBetter: true },
  { key: "inflammation", label: "Inflammation", higherBetter: false },
  { key: "clarity", label: "Mental clarity", short: "Clarity", higherBetter: true },
  { key: "stress", label: "Stress", higherBetter: false },
];

const OWN = "own:";
const validRating = (v) => Number.isInteger(v) && v >= 1 && v <= 10;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// One day's rating for any measure, built in or not. Blank is always null.
export const ratingOf = (e, key) => {
  if (!e) return null;
  if (!key.startsWith(OWN)) return e[key] ?? null;
  const id = key.slice(OWN.length);
  return e.custom && has(e.custom, id) ? e.custom[id] ?? null : null;
};

const asMeasure = (m) => ({ key: OWN + m.id, id: m.id, label: m.name, higherBetter: !!m.higherBetter, own: true, removed: !!m.archivedAt });
// The ones in use now. Removed ones keep their ratings but leave the Day
// view, Trends and insights.
export const ownMeasures = (data) => (data.measures || []).filter((m) => !m.archivedAt).map(asMeasure);
// Everything ever tracked, for reports about the past.
export const allOwnMeasures = (data) => (data.measures || []).map(asMeasure);

// Tidies saved or imported measures and ratings. The database refuses
// anything invalid, and one bad row would hold up every other save.
export const cleanMeasures = (list, now) => (Array.isArray(list) ? list : [])
  .filter((m) => m && m.id && String(m.name || "").trim())
  .map((m) => ({ id: String(m.id), name: String(m.name).trim().slice(0, MAX_NAME).trim(), higherBetter: !!m.higherBetter, archivedAt: m.archivedAt || "", createdAt: m.createdAt || now, updatedAt: m.updatedAt || now }));
export const cleanRatings = (custom) => Object.fromEntries(Object.entries(custom && typeof custom === "object" ? custom : {}).filter(([, v]) => validRating(v)));

// Two devices, or an imported backup, can add up to more than 10. The oldest
// 10 stay in use; the rest are set aside as removed, ratings and all.
export const capMeasures = (list, now) => {
  const sorted = [...(list || [])].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "") || a.id.localeCompare(b.id));
  let used = 0;
  return sorted.map((m) => (m.archivedAt || ++used <= MAX_MEASURES ? m : { ...m, archivedAt: now, updatedAt: now }));
};

// Why a name can't be used, or "" if it's fine.
export const nameProblem = (name, data, exceptId) => {
  const n = name.trim().toLowerCase();
  if (!n) return "Give it a name first.";
  if (n === "flare" || CORE_MEASURES.some((m) => [m.label, m.short, m.key].some((x) => x && x.toLowerCase() === n))) return "Pathways already rates that one.";
  if ((data.measures || []).some((m) => m.id !== exceptId && !m.archivedAt && m.name.toLowerCase() === n)) return "You're already tracking that.";
  return "";
};

// Line styles, so up to 10 stay tellable apart without using colour.
const DASHES = ["8 2", "2 2", "10 3 2 3", "4 4", "12 3", "6 2 2 2 2 2", "3 5", "14 3 3 3", "5 2 1 2", "1 5"];
export const ownLine = (index) => ({ tone: index % 2 ? "mute" : "ink", width: 1.5, dash: DASHES[index % DASHES.length], opacity: index % 2 ? 1 : 0.75 });
