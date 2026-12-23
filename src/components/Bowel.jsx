import { useState } from "react";
import { uid, today } from "../lib/utils.js";
import { BRISTOL } from "../lib/symptoms.js";

const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fmt12 = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

// Bowel movements, one entry each, typed with the Bristol stool chart.
// The time fills in only when logging today (a past day gets no guessed
// time) and can always be changed. "None today" records a day without one,
// which is different from not logging.
export function BowelCard({ f, date, saveEntry }) {
  const [adding, setAdding] = useState(false);
  const [time, setTime] = useState("");
  const [editing, setEditing] = useState(null);   // id whose time is being changed
  const list = f.bowel || [];
  const put = (bowel, none = false) => saveEntry({ ...f, date, bowel, bowelNone: none });
  const open = () => { setTime(date === today() ? nowHHMM() : ""); setAdding(true); };
  const add = (type) => { put([...list, { id: uid(), type, time }].sort((a, b) => (a.time || "99").localeCompare(b.time || "99"))); setAdding(false); };
  const setItemTime = (id, t) => put(list.map((b) => b.id === id ? { ...b, time: t } : b).sort((a, b) => (a.time || "99").localeCompare(b.time || "99")));
  const label = (t) => BRISTOL.find((x) => x.type === t);

  return (
    <div className="card">
      <div className="card-head">
        <h3>Bowel movements</h3>
        {list.length > 0 && <span className="hint">{list.length} today</span>}
        {!list.length && !adding && <button type="button" className={"btn ghost sm" + (f.bowelNone ? " on" : "")} aria-pressed={!!f.bowelNone} onClick={() => put([], !f.bowelNone)}>{f.bowelNone ? "✓ None today" : "None today"}</button>}
        <button className="btn ghost sm" onClick={() => adding ? setAdding(false) : open()}>{adding ? "Cancel" : "+ Add"}</button>
      </div>
      {adding && <div className="inline-add">
        <label className="ht-field bowel-time">Time <span className="hint" style={{ marginTop: -4 }}>{date === today() ? "Now, unless you change it" : "Optional"}</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <div className="ht-field">Type <span className="hint" style={{ marginTop: -4 }}>Tap the closest match. The rating is what each type usually means, not a diagnosis.</span></div>
        <div className="bristol">
          {BRISTOL.map((b) => <button key={b.type} type="button" onClick={() => add(b.type)}><b>{b.type}</b><span>{b.short}<small>{b.text}</small></span><em className={b.rate === "Healthy" ? "good" : ""}>{b.rate}<small>{b.means}</small></em></button>)}
        </div>
      </div>}
      {list.length > 0 && <ul className="list" style={{ marginTop: 8 }}>
        {list.map((b) => <li key={b.id}>
          <span style={{ flex: 1 }}>Type {b.type}<span className="muted"> · {label(b.type)?.short} · {label(b.type)?.rate}</span></span>
          {editing === b.id
            ? <input type="time" className="time-edit" value={b.time} autoFocus onChange={(e) => setItemTime(b.id, e.target.value)} onBlur={() => setEditing(null)} aria-label="Time" />
            : <button type="button" className="ht-link" style={{ fontSize: 12 }} onClick={() => setEditing(b.id)}>{b.time ? fmt12(b.time) : "add time"}</button>}
          <button className="ht-link" style={{ padding: "0 4px", fontSize: 13, lineHeight: 1 }} onClick={() => put(list.filter((x) => x.id !== b.id))} title="Remove" aria-label="Remove">×</button>
        </li>)}
      </ul>}
      {!list.length && !adding && <p className="empty">{f.bowelNone ? "Recorded: none today." : "Tap + Add each time. If there wasn't one today, tap None today, so it isn't mistaken for not logging."}</p>}
    </div>
  );
}
