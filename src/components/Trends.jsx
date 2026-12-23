import { useEffect, useMemo, useRef, useState } from "react";
import { ComposedChart, LineChart, Line, Area, XAxis, YAxis, Tooltip, ReferenceArea, ReferenceLine, ResponsiveContainer, CartesianGrid } from "recharts";
import { today, addDays, logged, changesOf } from "../lib/utils.js";
import { buildInsights, GROUPS } from "../lib/insights.js";
import InsightCard from "./InsightCard.jsx";
import { ownMeasures, ratingOf } from "../lib/measures.js";

// Trends: one measure at a time by default, picked from a bar of every
// measure (the four built in, then any the person added). "All" at the
// start of the bar puts every line on one chart, each switchable; the
// layout switch shows small charts of everything instead. The range picker
// scopes every chart, average and the "what changed" list. Insights further
// down always use all history: a 3-day window is too small to compare
// anything honestly.
//
// Lines are a 5-day average (each day stays visible as a faint dot), which
// takes out the day-to-day zigzag without hiding anything.

const RANGES = [["3D", 3, "3 days"], ["1W", 7, "1 week"], ["1M", 30, "1 month"], ["3M", 91, "3 months"], ["6M", 182, "6 months"], ["1Y", 365, "1 year"], ["2Y", 730, "2 years"], ["All", "all", "All time"], ["Custom", "custom", "Custom…"]];
const CORE = [
  { key: "energy", label: "Energy", higherBetter: true },
  { key: "inflammation", label: "Inflammation", short: "Inflam.", higherBetter: false },
  { key: "clarity", label: "Mental clarity", short: "Clarity", higherBetter: true },
  { key: "stress", label: "Stress", higherBetter: false },
];
// Line tones for "All": darkest first, so the first measures stand out.
const TONES = {
  light: [["#161616", 2.5], ["#5C5C5C", 2], ["#8A8A8A", 1.75], ["#B5B5B5", 1.75], ["#3A3A3A", 1.5], ["#767676", 1.5], ["#A3A3A3", 1.5], ["#4A4A4A", 1.25], ["#929292", 1.25], ["#C4C4C4", 1.25], ["#2A2A2A", 1], ["#6A6A6A", 1], ["#9E9E9E", 1], ["#BDBDBD", 1]],
  dark: [["#ECECEC", 2.5], ["#B4B4B4", 2], ["#8A8A8A", 1.75], ["#646464", 1.75], ["#D4D4D4", 1.5], ["#9E9E9E", 1.5], ["#767676", 1.5], ["#C4C4C4", 1.25], ["#8E8E8E", 1.25], ["#5A5A5A", 1.25], ["#E0E0E0", 1], ["#A8A8A8", 1], ["#7E7E7E", 1], ["#585858", 1]],
};
const readPref = (k, d) => { try { return localStorage.getItem("pathways:trends:" + k) || d; } catch (e) { return d; } };
const writePref = (k, v) => { try { localStorage.setItem("pathways:trends:" + k, v); } catch (e) {} };
const dayDiff = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
const mondayOf = (ds) => { const d = new Date(ds + "T12:00:00"); return addDays(ds, -((d.getDay() + 6) % 7)); };
const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const fmtDay = (d, o = { month: "short", day: "numeric" }) => new Date(d + "T12:00:00").toLocaleDateString("en-US", o);

const ChartIcon = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12 L6 7 L9 9.5 L14 4" /></svg>;
const GridIcon = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="2" y="2" width="5" height="5" rx="1.2" /><rect x="9" y="2" width="5" height="5" rx="1.2" /><rect x="2" y="9" width="5" height="5" rx="1.2" /><rect x="9" y="9" width="5" height="5" rx="1.2" /></svg>;
const AllIcon = () => <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M2 12 Q6 6 9 9 T16 5" /><path d="M2 15 Q6 11 9 12 T16 10" opacity=".55" /></svg>;
const Chevron = ({ left }) => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={left ? "M8.5 3 L4.5 7 L8.5 11" : "M5.5 3 L9.5 7 L5.5 11"} /></svg>;

export default function Trends({ data, dark, nutrition }) {
  const c = dark ? { ink: "#ECECEC", mute: "#7C7C7C", grid: "#262626", card: "#1E1E1E", line: "#2E2E2E", test: "#3A3320", testOp: 0.9, bad: "#E08A7C" } : { ink: "#161616", mute: "#8C8C8C", grid: "#EFEFEF", card: "#FFFFFF", line: "#E4E4E4", test: "#F3EDD9", testOp: 0.6, bad: "#9A3B2E" };
  const entries = data.entries.filter(logged);
  const first = entries[0]?.date || today();
  const [range, setRange] = useState("1M");
  const [custom, setCustom] = useState({ from: addDays(today(), -29), to: today() });
  const [open, setOpen] = useState({ macro: true, micro: true });
  // Layout and the measure in view are remembered. "Separate" from the old
  // design becomes small charts.
  const [layout, setLayoutState] = useState(() => readPref("layout", readPref("view", "") === "separate" ? "grid" : "chart"));
  const setLayout = (v) => { setLayoutState(v); writePref("layout", v); };
  const [measure, setMeasureState] = useState(() => readPref("measure", "energy"));
  const setMeasure = (v) => { setMeasureState(v); writePref("measure", v); };
  const MEASURES = useMemo(() => [...CORE, ...ownMeasures(data)], [data.measures]);
  // "All": only choices someone made are remembered; their own measures start hidden.
  const [picked, setPicked] = useState(() => { try { return JSON.parse(readPref("hidden", "{}")) || {}; } catch (e) { return {}; } });
  const isHidden = (m) => picked[m.key] ?? !!m.own;
  const toggle = (m) => setPicked((h) => { const n = { ...h, [m.key]: !isHidden(m) }; writePref("hidden", JSON.stringify(n)); return n; });

  // ---- the window being shown, and the same-length window before it
  const days = RANGES.find(([k]) => k === range)?.[1];
  const to = range === "Custom" ? custom.to : today();
  const from = range === "Custom" ? custom.from : days === "all" ? first : addDays(to, -(days - 1));
  const len = dayDiff(from, to) + 1;
  const prevTo = addDays(from, -1), prevFrom = addDays(from, -len);
  const inWin = entries.filter((e) => e.date >= from && e.date <= to);
  const inPrev = entries.filter((e) => e.date >= prevFrom && e.date <= prevTo);
  const weekly = len > 120;     // long ranges plot weekly averages so the line stays readable
  const smoothing = !weekly && len > 10;

  // ---- rows: every day in range (gaps stay gaps), or weekly averages.
  // Each measure also gets "<key>__s": a 5-day average of the days that
  // have a rating (centred, so it doesn't lag behind).
  const rows = useMemo(() => {
    const byDate = Object.fromEntries(inWin.map((e) => [e.date, e]));
    let out;
    if (!weekly) {
      out = [];
      for (let d = from; d <= to; d = addDays(d, 1)) {
        const e = byDate[d];
        out.push({ date: d, ...Object.fromEntries(MEASURES.map((m) => [m.key, ratingOf(e, m.key)])), flare: e?.flare ? e.severity || 1 : null });
      }
    } else {
      const weeks = {};
      inWin.forEach((e) => { (weeks[mondayOf(e.date)] ||= []).push(e); });
      out = Object.keys(weeks).sort().map((w) => ({ date: w, ...Object.fromEntries(MEASURES.map((m) => [m.key, mean(weeks[w].map((e) => ratingOf(e, m.key)))])), flare: weeks[w].filter((e) => e.flare).length || null }));
    }
    MEASURES.forEach((m) => out.forEach((r, i) => {
      if (!smoothing) { r[m.key + "__s"] = r[m.key]; return; }
      const near = out.slice(Math.max(0, i - 2), i + 3).map((x) => x[m.key]).filter((v) => v != null);
      r[m.key + "__s"] = near.length ? Math.round((near.reduce((s, v) => s + v, 0) / near.length) * 100) / 100 : null;
    }));
    return out;
  }, [data, MEASURES, from, to, weekly, smoothing]);

  const present = MEASURES.filter((m) => entries.some((e) => ratingOf(e, m.key) != null));
  const tone = (m) => TONES[dark ? "dark" : "light"][Math.max(0, present.indexOf(m)) % 14];
  const cur = measure === "all" ? null : present.find((m) => m.key === measure) || present[0] || null;
  const stat = (m) => {
    const vals = inWin.map((e) => ratingOf(e, m.key)).filter((v) => v != null);
    const a = mean(vals), p = mean(inPrev.map((e) => ratingOf(e, m.key)));
    const d = a != null && p != null && range !== "All" ? a - p : null;
    const better = d != null && Math.abs(d) >= 0.05 ? (m.higherBetter ? d > 0 : d < 0) : null;
    return { a, d, better, best: vals.length ? (m.higherBetter ? Math.max(...vals) : Math.min(...vals)) : null, worst: vals.length ? (m.higherBetter ? Math.min(...vals) : Math.max(...vals)) : null, n: vals.length };
  };

  // Starts, stops and dose changes inside the range: a thin dotted line on
  // the chart, and a line each in "what changed". On weekly views the
  // dotted line snaps to the week it falls in.
  const changes = changesOf(data).filter((ch) => ch.date >= from && ch.date <= to);
  const marks = changes.map((ch) => (weekly ? mondayOf(ch.date) : ch.date));
  const windows = data.interventions.filter((i) => i.start && i.status !== "baseline").map((i) => ({ ...i, end: i.end || today() }))
    .filter((w) => w.start <= to && w.end >= from).map((w) => ({ ...w, x1: weekly ? mondayOf(w.start < from ? from : w.start) : (w.start < from ? from : w.start), x2: weekly ? mondayOf(w.end > to ? to : w.end) : (w.end > to ? to : w.end) }));
  const flareDays = inWin.filter((e) => e.flare).length;
  const testingIds = new Set(data.interventions.filter((i) => i.status === "testing").map((i) => i.id));
  const changeRows = [
    // Tests that began before the range: still going, or ended inside it.
    ...windows.filter((w) => w.start < from).map((w) => ({ key: "w" + w.id, date: "Earlier", text: w.status === "testing" && w.end >= today() ? `Testing ${w.name} since ${fmtDay(w.start)}` : `${w.name} test, ${fmtDay(w.start)} – ${fmtDay(w.end)}`, testing: w.status === "testing" })),
    ...changes.flatMap((ch) => ch.items.map((x, k) => ({ key: ch.date + k, date: fmtDay(ch.date), text: `${x.verb === "Started" && x.test ? "Started testing" : x.verb} ${x.name}`, testing: x.verb === "Started" && testingIds.has(x.id) }))),
  ];

  const tickFmt = (d) => {
    if (len <= 7) return fmtDay(d, { weekday: "short" });
    if (len <= 120) return fmtDay(d);
    return fmtDay(d, { month: "short", year: "2-digit" });
  };
  const tipLabel = (d) => weekly ? `Week of ${fmtDay(d, { month: "short", day: "numeric", year: "numeric" })}` : fmtDay(d, { weekday: "short", month: "short", day: "numeric" });
  const priorLabel = range === "All" ? null : range === "Custom" ? `previous ${len} days` : `previous ${{ "3D": "3 days", "1W": "week", "1M": "30 days", "3M": "3 months", "6M": "6 months", "1Y": "year", "2Y": "2 years" }[range]}`;

  // ---- the measure bar: no scrollbar, a chevron at whichever edge has more
  const bar = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const measureEdges = () => { const el = bar.current; if (!el) return; const e = { start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 }; setEdges((o) => (o.start === e.start && o.end === e.end ? o : e)); };
  useEffect(() => { measureEdges(); window.addEventListener("resize", measureEdges); return () => window.removeEventListener("resize", measureEdges); });
  const nudge = (dir) => { const el = bar.current; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: "smooth" }); };

  const insights = useMemo(() => buildInsights(data, { nutrition }), [data, nutrition]);
  const grouped = GROUPS.map((g) => ({ ...g, items: insights.filter((x) => x.group === g.key) })).filter((g) => g.items.length);

  // ---- shared chart parts
  const xAxis = (hide) => <XAxis dataKey="date" hide={hide} tickFormatter={tickFmt} stroke={c.mute} tickLine={false} axisLine={false} minTickGap={28} fontSize={10} />;
  const yAxis = (hide) => <YAxis hide={hide} domain={[0, 10]} ticks={[0, 5, 10]} stroke={c.mute} tickLine={false} axisLine={false} width={22} fontSize={10} />;
  const bands = windows.map((w) => <ReferenceArea key={w.id} x1={w.x1} x2={w.x2} fill={c.test} fillOpacity={c.testOp} strokeOpacity={0} />);
  const lines = marks.map((x, k) => <ReferenceLine key={"m" + k} x={x} stroke={c.mute} strokeDasharray="2 3" strokeWidth={1} />);
  const tip = (fmt) => <Tooltip labelFormatter={tipLabel} formatter={fmt} contentStyle={{ borderRadius: 12, border: `1px solid ${c.line}`, background: c.card, color: c.ink, fontSize: 12 }} cursor={{ stroke: c.mute, strokeDasharray: "3 3" }} />;
  const delta = (s) => s.better == null ? null : <span className={"tr-delta " + (s.better ? "good" : "bad")}>{s.d > 0 ? "▲" : "▼"} {Math.abs(s.d).toFixed(1)} {s.better ? "better" : "worse"}<span className="tr-vs"> than the {priorLabel}</span></span>;

  const one = (m) => {
    const s = stat(m);
    const dot = (pp) => {
      if (pp.value == null) return <g key={pp.payload.date} />;
      if (pp.payload.flare) return <circle key={pp.payload.date} cx={pp.cx} cy={pp.cy} r={4.5} fill={c.bad} stroke={c.card} strokeWidth={1.5} />;
      return weekly || len > 92 ? <g key={pp.payload.date} /> : <circle key={pp.payload.date} cx={pp.cx} cy={pp.cy} r={2} fill={c.ink} fillOpacity={0.28} />;
    };
    return (
      <div className="tr-card">
        <div className="tr-card-head"><span className="tr-name">{m.label}</span>{delta(s)}</div>
        <div style={{ height: 220 }}>
          <ResponsiveContainer>
            <ComposedChart data={rows} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs><linearGradient id="trArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.ink} stopOpacity={dark ? 0.22 : 0.15} /><stop offset="1" stopColor={c.ink} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={c.grid} vertical={false} />
              {xAxis(false)}{yAxis(false)}
              {tip((v, name) => [v == null ? "—" : Number(v).toFixed(name === "day" ? 0 : 1), name === "day" ? (weekly ? "Week average" : "That day") : "5-day average"])}
              {bands}{lines}
              <Area type="monotone" dataKey={m.key + "__s"} name={smoothing ? "avg" : "day"} stroke={c.ink} strokeWidth={2.5} fill="url(#trArea)" connectNulls isAnimationActive={false} dot={false} activeDot={false} />
              {smoothing && <Line type="monotone" dataKey={m.key} name="day" stroke="none" isAnimationActive={false} dot={dot} activeDot={{ r: 4, fill: c.ink, stroke: c.card, strokeWidth: 2 }} />}
              {!smoothing && <Line type="monotone" dataKey={m.key} name="day" stroke="none" legendType="none" tooltipType="none" isAnimationActive={false} dot={(pp) => pp.payload.flare && pp.value != null ? <circle key={pp.payload.date} cx={pp.cx} cy={pp.cy} r={4.5} fill={c.bad} stroke={c.card} strokeWidth={1.5} /> : <g key={pp.payload.date} />} activeDot={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="tr-stats">
          <div><small>Average</small><b>{s.a != null ? s.a.toFixed(1) : "—"}</b></div>
          <div><small>Best day</small><b>{s.best ?? "—"}</b></div>
          <div><small>Hardest day</small><b>{s.worst ?? "—"}</b></div>
        </div>
        <p className="hint tr-foot">{m.higherBetter ? "Higher" : "Lower"} is better · {s.n} rated day{s.n === 1 ? "" : "s"}{smoothing ? " · the line is a 5-day average, dots are each day" : weekly ? " · weekly averages" : ""}</p>
      </div>
    );
  };

  const all = () => {
    const shown = present.filter((m) => !isHidden(m));
    return (
      <div className="tr-card">
        {shown.length ? (
          <div style={{ height: 230 }}>
            <ResponsiveContainer>
              <ComposedChart data={rows} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={c.grid} vertical={false} />
                {xAxis(false)}{yAxis(false)}
                {tip((v, name) => [v == null ? "—" : Number(v).toFixed(1), name])}
                {bands}{lines}
                {[...shown].reverse().map((m) => { const [col, w] = tone(m); return <Line key={m.key} type="monotone" dataKey={m.key + "__s"} name={m.label} stroke={col} strokeWidth={w} strokeLinecap="round" connectNulls isAnimationActive={false} activeDot={{ r: 3.5, fill: col, stroke: c.card, strokeWidth: 2 }}
                  dot={m.key === "energy" ? (pp) => pp.payload.flare && pp.value != null ? <circle key={pp.payload.date} cx={pp.cx} cy={pp.cy} r={4.5} fill={c.bad} stroke={c.card} strokeWidth={1.5} /> : <g key={pp.payload.date} /> : false} />; })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="empty">Every line is hidden. Tap one below to show it.</p>}
        <div className="tr-legend" role="group" aria-label="Lines shown">
          {present.map((m) => { const off = isHidden(m), [col, w] = tone(m); const s = stat(m); return (
            <button key={m.key} type="button" className={off ? "off" : ""} aria-pressed={!off} onClick={() => toggle(m)} title={`${off ? "Show" : "Hide"} ${m.label}`}>
              <span className="sw" style={{ height: w + 0.5, background: off ? "var(--line)" : col }} />
              <span className="nm">{m.label}</span>
              <b>{s.a != null ? s.a.toFixed(1) : "—"}</b>
            </button>); })}
        </div>
        <p className="hint tr-foot">Tap to show or hide a line.{present.some((m) => m.own) ? " Your own ratings start hidden so the chart stays readable." : ""}{smoothing ? " Lines are 5-day averages." : ""}</p>
      </div>
    );
  };

  const grid = () => (
    <div className="tr-grid">
      {present.map((m) => { const s = stat(m); return (
        <button key={m.key} type="button" className="tr-mini" onClick={() => { setMeasure(m.key); setLayout("chart"); }} aria-label={`${m.label}: open full size`}>
          <span className="tr-mini-name">{m.label}</span>
          <span className="tr-mini-num"><b>{s.a != null ? s.a.toFixed(1) : "—"}</b>{s.better != null && <span className={"tr-delta " + (s.better ? "good" : "bad")}>{s.d > 0 ? "▲" : "▼"} {Math.abs(s.d).toFixed(1)}</span>}</span>
          <span style={{ height: 60, display: "block" }}>
            <ResponsiveContainer>
              <LineChart data={rows} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                {xAxis(true)}{yAxis(true)}
                {bands}
                <Line type="monotone" dataKey={m.key + "__s"} stroke={c.ink} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </span>
          <span className="tr-mini-dir">{m.higherBetter ? "Higher" : "Lower"} is better</span>
        </button>); })}
    </div>
  );

  return (
    <>
      <div className="tr-head">
        <div>
          <h2>Trends & insights</h2>
          <span className="hint">{inWin.length} logged day{inWin.length === 1 ? "" : "s"} in this range</span>
        </div>
        <div className="tr-tools">
          <div className="tr-seg" role="group" aria-label="Layout">
            <button type="button" className={layout === "chart" ? "on" : ""} aria-pressed={layout === "chart"} aria-label="One chart" title="One chart" onClick={() => setLayout("chart")}><ChartIcon /></button>
            <button type="button" className={layout === "grid" ? "on" : ""} aria-pressed={layout === "grid"} aria-label="Small charts" title="Small charts" onClick={() => setLayout("grid")}><GridIcon /></button>
          </div>
          <label className="tr-range"><span className="sr-only">Date range</span>
            <select value={range} onChange={(e) => setRange(e.target.value)}>{RANGES.map(([k, , label]) => <option key={k} value={k}>{label}</option>)}</select>
          </label>
        </div>
      </div>
      {range === "Custom" && <div className="range-custom">
        <label>From <input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} /></label>
        <label>To <input type="date" value={custom.to} min={custom.from} max={today()} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} /></label>
      </div>}

      {inWin.length === 0 || !present.length ? <div className="tr-card"><p className="empty">No days logged in this range.{entries.length ? " Try a longer one." : " Two or more logged days and the charts show up here."}</p></div> : <>
        {layout === "chart" && <div className="mbar-wrap">
          <div className="mbar" role="group" aria-label="Measure" ref={bar} onScroll={measureEdges}>
            <button type="button" className={"mchip" + (!cur ? " on" : "")} aria-pressed={!cur} onClick={() => setMeasure("all")}><small>All</small><AllIcon /></button>
            {present.map((m) => { const on = cur === m, s = stat(m); return (
              <button key={m.key} type="button" className={"mchip" + (on ? " on" : "")} aria-pressed={on} onClick={() => setMeasure(m.key)}><small>{m.short || m.label}</small><b>{s.a != null ? s.a.toFixed(1) : "—"}</b></button>); })}
          </div>
          {!edges.start && <button type="button" className="mbar-arrow l" aria-label="Earlier measures" onClick={() => nudge(-1)}><Chevron left /></button>}
          {!edges.end && <button type="button" className="mbar-arrow r" aria-label="More measures" onClick={() => nudge(1)}><Chevron /></button>}
        </div>}
        {layout === "chart" ? (cur ? one(cur) : all()) : grid()}
        <div className="tr-changes">
          <span className="tr-changes-title">What changed in this range</span>
          {changeRows.map((r) => <div key={r.key} className="tr-change"><span className="tr-change-date">{r.date}</span><span className="tr-change-text">{r.text}</span>{r.testing && <span className="pill testing">testing</span>}</div>)}
          {flareDays > 0 && <div className="tr-change"><span className="tr-change-date">{flareDays} day{flareDays === 1 ? "" : "s"}</span><span className="tr-change-text"><span className="tr-flare" aria-hidden="true" />Flare{flareDays === 1 ? "" : "s"} (red dots)</span></div>}
          {!changeRows.length && !flareDays && <p className="hint" style={{ margin: 0 }}>Nothing started, stopped or changed dose in this range, and no flares.</p>}
          {windows.length > 0 && <p className="hint" style={{ margin: 0 }}>Yellow shading on the charts is a test; dotted lines mark a change.</p>}
        </div>
      </>}

      <div className="ins-head">
        <h3>Insights</h3>
        <span className="hint">From all your history, not just the range above.</span>
      </div>
      {grouped.map((g) => (
        <details key={g.key} className="ins-group" open={!!open[g.key]} onToggle={(e) => { const isOpen = e.currentTarget.open; setOpen((o) => o[g.key] === isOpen ? o : { ...o, [g.key]: isOpen }); }}>
          <summary><span className="ins-title">{g.label}</span><span className="ins-count">{g.items.length}</span></summary>
          <p className="hint ins-hint">{g.hint}</p>
          <div className="insights">
            {g.items.map((x, i) => <InsightCard key={x.title + i} x={x} />)}
          </div>
        </details>
      ))}
    </>
  );
}
