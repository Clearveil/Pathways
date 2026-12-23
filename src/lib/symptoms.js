// Symptoms and bowel movements. Pure functions only.
//
// data.symptoms is the person's list (their Index): [{ id, name, archivedAt }].
// Each day keeps what happened that day, so renaming or removing one from
// the list never changes a past day:
//   entry.symptoms   [{ id, sid, name, triggers: [{ kind, name, day }] }]
//                    sid is the list item's id, or null for a one-off.
//                    day is 0 for the same day, -1 for the day before.
//   entry.bowel      [{ id, type: 1..7, time: "HH:MM" or "" }]
//   entry.bowelNone  true when "None today" was tapped
//
// A symptom left unchecked on a day that was rated counts as "didn't have it",
// the same way an unchecked supplement on a rated day counts as missed.
// No imports from utils.js: it imports this file.
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2, 9));

export const MAX_SYMPTOMS = 40;
export const MAX_SYMPTOM_NAME = 40;

// The Bristol stool chart, in plain words, with what each type usually means:
// 1-2 constipation, 3-4 healthy, 6-7 diarrhea. Medical sources disagree on 5
// (some call it normal, some loose), so it sits in between. The scale is
// about how fast things move through, not how well food was digested.
export const BRISTOL = [
  { type: 1, short: "Hard lumps", text: "Separate hard lumps, hard to pass", rate: "Poor", means: "constipated" },
  { type: 2, short: "Lumpy", text: "Lumpy and sausage-shaped", rate: "Not great", means: "a bit constipated" },
  { type: 3, short: "Cracked", text: "Sausage-shaped with cracks on the surface", rate: "Healthy", means: "normal" },
  { type: 4, short: "Smooth", text: "Smooth and soft, like a sausage or snake", rate: "Healthy", means: "normal" },
  { type: 5, short: "Soft blobs", text: "Soft blobs with clear edges", rate: "Okay", means: "a bit loose" },
  { type: 6, short: "Mushy", text: "Fluffy, mushy pieces with ragged edges", rate: "Not great", means: "loose" },
  { type: 7, short: "Watery", text: "Watery, no solid pieces", rate: "Poor", means: "diarrhea" },
];
export const bristolGroup = (t) => (t <= 2 ? "hard" : t <= 4 ? "typical" : "loose");

const str = (v, n) => String(v ?? "").trim().slice(0, n).trim();
const TIME = /^(([01][0-9]|2[0-3]):[0-5][0-9])?$/;

// Tidies saved or imported data. The database refuses anything invalid, and
// one bad row would hold up every other save.
export const cleanSymptomList = (list, now) => (Array.isArray(list) ? list : [])
  .filter((s) => s && s.id && str(s.name, MAX_SYMPTOM_NAME))
  .map((s) => ({ id: String(s.id), name: str(s.name, MAX_SYMPTOM_NAME), archivedAt: s.archivedAt || "", createdAt: s.createdAt || now, updatedAt: s.updatedAt || now }));

export const cleanHad = (list) => (Array.isArray(list) ? list : [])
  .filter((x) => x && str(x.name, MAX_SYMPTOM_NAME))
  .slice(0, 60)
  .map((x) => ({
    id: String(x.id || uid()), sid: x.sid ? String(x.sid) : null, name: str(x.name, MAX_SYMPTOM_NAME),
    triggers: (Array.isArray(x.triggers) ? x.triggers : []).filter((t) => t && str(t.name, 80)).slice(0, 80)
      .map((t) => ({ kind: str(t.kind, 20) || "other", name: str(t.name, 80), day: t.day === -1 ? -1 : 0 })),
  }));

export const cleanBowel = (list) => (Array.isArray(list) ? list : [])
  .filter((b) => b && Number.isInteger(b.type) && b.type >= 1 && b.type <= 7)
  .slice(0, 20)
  .map((b) => ({ id: String(b.id || uid()), type: b.type, time: TIME.test(b.time || "") ? b.time || "" : "" }));

// Two devices, or an imported backup, can add up to more than 40. The oldest
// stay in the list; the rest are set aside as removed, history and all.
export const capSymptoms = (list, now) => {
  const sorted = [...(list || [])].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "") || a.id.localeCompare(b.id));
  let used = 0;
  return sorted.map((s) => (s.archivedAt || ++used <= MAX_SYMPTOMS ? s : { ...s, archivedAt: now, updatedAt: now }));
};

export const activeSymptoms = (data) => (data.symptoms || []).filter((s) => !s.archivedAt);

// Why a name can't be used, or "" if it's fine.
export const symptomNameProblem = (name, data, exceptId) => {
  const n = name.trim().toLowerCase();
  if (!n) return "Give it a name first.";
  if (activeSymptoms(data).some((s) => s.id !== exceptId && s.name.toLowerCase() === n)) return "That one's already in your list.";
  return "";
};

// Everything on a day that could have set a symptom off, for the "did
// anything trigger this?" picker. Names only, each once.
export function dayItems(data, e) {
  if (!e) return [];
  const out = [], seen = new Set();
  const add = (kind, name) => { const n = String(name || "").trim(); const k = n.toLowerCase(); if (n && !seen.has(k)) { seen.add(k); out.push({ kind, name: n }); } };
  const byId = Object.fromEntries((data.interventions || []).map((i) => [i.id, i]));
  (data.meals || []).filter((m) => m.date === e.date && (e.meals || []).includes(`${m.meal}|${m.items}`)).forEach((m) => add("food", m.items));
  (e.extras || []).forEach((x) => add("food", x.items));
  (e.drinks || []).forEach((d) => add("drink", d.name));
  (e.taken || []).forEach((id) => byId[id] && add(byId[id].type, byId[id].name));
  Object.entries(e.activityStatus || {}).forEach(([id, st]) => (st === "done" || st === "modified") && byId[id] && add(byId[id].type === "treatment" ? "treatment" : "activity", byId[id].name));
  (e.routineExtras || []).forEach((x) => add(x.kind || "other", x.name));
  (data.workouts || []).filter((w) => w.date === e.date && ["done", "modified"].includes((e.woStatus || {})[`${w.workout}|${w.details}`])).forEach((w) => add("activity", w.workout));
  (e.extraWorkouts || []).forEach((x) => add("activity", x.workout));
  return out;
}

// "pizza, coffee (the day before)"
export const triggerText = (triggers) => {
  const t = triggers || [];
  const same = t.filter((x) => x.day !== -1).map((x) => x.name), before = t.filter((x) => x.day === -1).map((x) => x.name);
  return [same.join(", "), before.length ? `${before.join(", ")} (the day before)` : ""].filter(Boolean).join("; ");
};
