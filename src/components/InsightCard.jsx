import { useState } from "react";

// One insight: what it found, the numbers side by side, then what it means.
// Everything comes from buildInsights (lib/insights.js); nothing is worked
// out here. Cards with nothing to compare are still a title and a sentence.
const show = (v, pct) => (pct ? `${Math.round(v * 100)}%` : v.toFixed(1));
// Worked out from the numbers as shown, so 5.2 and 5.9 always read +0.7.
const moved = (r) => {
  const k = r.pct ? 1 : 10, d = Math.round(r.a * (r.pct ? 100 : 10)) - Math.round(r.b * (r.pct ? 100 : 10));
  return d ? `${d > 0 ? "+" : "−"}${r.pct ? Math.abs(d) : (Math.abs(d) / k).toFixed(1)}${r.pct ? "%" : ""}` : "0";
};
const quietRow = (r) => ["about same", "small gap", "maybe chance"].includes(r.word);
const days = (n) => `${n} day${n === 1 ? "" : "s"}`;

// The numbers side by side. Reports use it too.
export function InsightTable({ t, className = "ins-t" }) {
  return (
    <table className={className}>
      <thead><tr><td>{className === "ins-t" ? null : t.tab}</td>{t.cols.map((c, k) => <th key={k} scope="col">{c}<small>{days(t.days[k])}</small></th>)}<th scope="col">Change</th></tr></thead>
      <tbody>{t.rows.map((r, k) => (
        <tr key={k} className={(r.top ? "top " : "") + (quietRow(r) ? "quiet" : "")}>
          <th scope="row">{r.label}{r.sub && <small>{r.sub}</small>}</th>
          <td>{show(r.b, r.pct)}</td><td>{show(r.a, r.pct)}</td>
          <td className="ins-ch">{r.word !== "about same" && <span>{moved(r)}</span>} {r.word}</td>
        </tr>))}</tbody>
    </table>
  );
}

export default function InsightCard({ x }) {
  const v = x.view;
  const [at, setAt] = useState(v?.at || 0);
  if (!v) return <div className={"insight " + x.tone}><b>{x.title}</b>{x.body}</div>;
  const t = v.tables[at] || v.tables[0];
  return (
    <div className={"insight " + x.tone}>
      <b>{x.title}</b>
      <p className="ins-found">{v.headline}</p>
      {v.lead && <p className="ins-small">{v.lead}</p>}
      {v.tables.length > 1 && <div className="ins-tabs" role="group" aria-label="Which days">
        {v.tables.map((y, k) => <button key={k} type="button" className={at === k ? "on" : ""} aria-pressed={at === k} onClick={() => setAt(k)}>{y.tab}</button>)}
      </div>}
      <InsightTable t={t} />
      {v.text && <p>{v.text}</p>}
      {v.notes && <p className="ins-small">{v.notes}</p>}
      {v.fine && <details className="ins-fine"><summary>How sure is this?</summary><p>{v.fine}</p></details>}
    </div>
  );
}
