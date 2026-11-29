import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../api/client";
import usePolling from "../hooks/usePolling";
import { Empty, ErrorBox, Field, Loading, PageHead, Stat } from "../components/ui";
import { addDays, fmtDate, ktmToday, money } from "../utils/format";

const pad = (n) => String(n).padStart(2, "0");
const monthRange = (y, m) => ({ from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}` });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const PRESETS = [
  ["today", "Today"], ["yesterday", "Yesterday"], ["date", "Specific date"], ["range", "Date range"],
  ["month", "This month"], ["prevMonth", "Last month"], ["monthPick", "Pick a month"], ["year", "Year"],
];

/** Turns the selected preset into an inclusive range and a "kind" that picks the chart granularity. */
function resolveRange(p) {
  const today = ktmToday();
  const [ty, tm] = today.split("-").map(Number);
  switch (p.preset) {
    case "today": return { from: today, to: today, kind: "day", label: "Today" };
    case "yesterday": { const d = addDays(today, -1); return { from: d, to: d, kind: "day", label: "Yesterday" }; }
    case "date": return { from: p.date, to: p.date, kind: "day", label: fmtDate(p.date) };
    case "range": return { from: p.from, to: p.to, kind: "range", label: `${fmtDate(p.from)} – ${fmtDate(p.to)}` };
    case "month": return { ...monthRange(ty, tm), kind: "month", year: ty, month: tm, label: `${MONTHS[tm - 1]} ${ty}` };
    case "prevMonth": { const y = tm === 1 ? ty - 1 : ty; const m = tm === 1 ? 12 : tm - 1; return { ...monthRange(y, m), kind: "month", year: y, month: m, label: `${MONTHS[m - 1]} ${y}` }; }
    case "monthPick": { const [y, m] = p.month.split("-").map(Number); return { ...monthRange(y, m), kind: "month", year: y, month: m, label: `${MONTHS[m - 1]} ${y}` }; }
    default: return { from: `${p.year}-01-01`, to: `${p.year}-12-31`, kind: "year", year: Number(p.year), label: `Year ${p.year}` };
  }
}

function previousOf(r) {
  if (r.kind === "day") { const d = addDays(r.from, -1); return { from: d, to: d, kind: "day", label: fmtDate(d) }; }
  if (r.kind === "month") { const y = r.month === 1 ? r.year - 1 : r.year; const m = r.month === 1 ? 12 : r.month - 1; return { ...monthRange(y, m), kind: "month", label: `${MONTHS[m - 1]} ${y}` }; }
  if (r.kind === "year") return { from: `${r.year - 1}-01-01`, to: `${r.year - 1}-12-31`, kind: "year", label: `Year ${r.year - 1}` };
  const days = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400000) + 1;
  const to = addDays(r.from, -1); const from = addDays(to, -(days - 1));
  return { from, to, kind: "range", label: `${fmtDate(from)} – ${fmtDate(to)}` };
}

async function loadSeries(r) {
  if (r.kind === "day") {
    const res = await api.get("/reports/hourly", { params: { date: r.from } });
    return res.data;
  }
  if (r.kind === "month") {
    const res = await api.get("/reports/daily", { params: { year: r.year, month: r.month } });
    return res.data;
  }
  if (r.kind === "year") {
    const res = await api.get("/reports/monthly", { params: { year: r.year } });
    return res.data;
  }
  // custom range: daily points across the months it touches (or monthly points for long ranges)
  const [fy, fm] = r.from.split("-").map(Number);
  const [ty, tm] = r.to.split("-").map(Number);
  const span = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400000) + 1;
  const out = [];
  if (span <= 92) {
    for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, (m = 1)) : m++) {
      const res = await api.get("/reports/daily", { params: { year: y, month: m } });
      res.data.forEach((pt) => {
        const date = `${y}-${pad(m)}-${pad(pt.bucket)}`;
        if (date >= r.from && date <= r.to) out.push({ ...pt, label: `${pt.bucket} ${MONTHS[m - 1]}` });
      });
    }
  } else {
    for (let y = fy; y <= ty; y++) {
      const res = await api.get("/reports/monthly", { params: { year: y } });
      res.data.forEach((pt) => {
        const first = `${y}-${pad(pt.bucket)}-01`;
        const last = monthRange(y, pt.bucket).to;
        if (last >= r.from && first <= r.to) out.push({ ...pt, label: `${pt.label} ${y}` });
      });
    }
  }
  return out;
}

const METRICS = [
  { key: "collectedRevenue", label: "Sales collected", fmt: money },
  { key: "totalOrders", label: "Orders", fmt: (v) => v },
  { key: "itemsSold", label: "Food items sold", fmt: (v) => v },
  { key: "pendingAmount", label: "Pending payment", fmt: money, inverse: true },
  { key: "paidOrders", label: "Paid orders", fmt: (v) => v },
  { key: "cancelledOrders", label: "Cancelled orders", fmt: (v) => v, inverse: true },
  { key: "averageOrderValue", label: "Average order value", fmt: money },
];

function Delta({ now, before, inverse }) {
  if (before == null) return null;
  const a = Number(now), b = Number(before);
  if (a === b) return <span className="delta flat">no change</span>;
  if (b === 0) return <span className="delta flat">new</span>;
  const pct = ((a - b) / b) * 100;
  const good = inverse ? pct < 0 : pct > 0;
  return <span className={`delta ${good ? "up" : "down"}`}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct).toFixed(pct > 99 ? 0 : 1)}%</span>;
}

const compact = (v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : v);

export default function Dashboard() {
  const today = ktmToday();
  const [p, setP] = useState({ preset: "today", date: today, from: addDays(today, -6), to: today, month: today.slice(0, 7), year: today.slice(0, 4) });
  const [compare, setCompare] = useState("none"); // none | previous | custom
  const [cFrom, setCFrom] = useState(addDays(today, -13));
  const [cTo, setCTo] = useState(addDays(today, -7));
  const set = (patch) => setP((s) => ({ ...s, ...patch }));

  const range = useMemo(() => resolveRange(p), [p]);
  const rangeValid = range.from && range.to && range.from <= range.to && !Number.isNaN(Date.parse(range.from)) && !Number.isNaN(Date.parse(range.to));
  const other = compare === "previous" ? previousOf(range) : compare === "custom" && cFrom && cTo && cFrom <= cTo ? { from: cFrom, to: cTo, label: `${fmtDate(cFrom)} – ${fmtDate(cTo)}` } : null;

  const key = JSON.stringify([range.from, range.to, other?.from, other?.to]);
  const { data, error, loading, reload } = usePolling(async () => {
    if (!rangeValid) return null;
    const q = (r) => ({ params: { from: r.from, to: r.to } });
    const [summary, items, series, otherSummary] = await Promise.all([
      api.get("/reports/summary", q(range)).then((r) => r.data),
      api.get("/reports/items", { params: { from: range.from, to: range.to, limit: 10 } }).then((r) => r.data),
      loadSeries(range),
      other ? api.get("/reports/summary", q(other)).then((r) => r.data) : Promise.resolve(null),
    ]);
    return { summary, items, series, otherSummary };
  }, [key], 30000);

  const peak = data?.series?.reduce((best, pt) => (Number(pt.revenue) > Number(best?.revenue ?? 0) ? pt : best), null);
  const maxQty = data?.items?.[0]?.quantity || 1;
  const chartTitle = { day: "Sales by hour", month: "Sales by day", year: "Sales by month", range: "Sales over time" }[range.kind];
  const peakWord = { day: "Busiest hour", month: "Best day", year: "Best month", range: "Best period" }[range.kind];

  return (
    <>
      <PageHead title="Dashboard" subtitle={`${range.label} · collected payments only; cancelled orders never count`} />

      <div className="card mb">
        <div className="filters" style={{ borderBottom: 0 }}>
          <Field label="Period">
            <select className="select sm" value={p.preset} onChange={(e) => set({ preset: e.target.value })}>
              {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          {p.preset === "date" && <Field label="Date"><input className="input sm" type="date" max={today} value={p.date} onChange={(e) => set({ date: e.target.value })} /></Field>}
          {p.preset === "range" && <>
            <Field label="From"><input className="input sm" type="date" max={p.to} value={p.from} onChange={(e) => set({ from: e.target.value })} /></Field>
            <Field label="To"><input className="input sm" type="date" min={p.from} value={p.to} onChange={(e) => set({ to: e.target.value })} /></Field>
          </>}
          {p.preset === "monthPick" && <Field label="Month"><input className="input sm" type="month" value={p.month} onChange={(e) => e.target.value && set({ month: e.target.value })} /></Field>}
          {p.preset === "year" && <Field label="Year"><input className="input sm" type="number" min="2000" max="2100" value={p.year} onChange={(e) => e.target.value.length === 4 && set({ year: e.target.value })} /></Field>}
          <Field label="Compare with">
            <select className="select sm" value={compare} onChange={(e) => setCompare(e.target.value)}>
              <option value="none">Nothing</option><option value="previous">Previous period</option><option value="custom">Custom period</option>
            </select>
          </Field>
          {compare === "custom" && <>
            <Field label="Compare from"><input className="input sm" type="date" value={cFrom} onChange={(e) => setCFrom(e.target.value)} /></Field>
            <Field label="Compare to"><input className="input sm" type="date" value={cTo} onChange={(e) => setCTo(e.target.value)} /></Field>
          </>}
        </div>
      </div>

      {!rangeValid ? <div className="card"><Empty title="Choose a valid period">The end date can't be before the start date.</Empty></div>
        : loading && !data ? <Loading /> : error && !data ? <ErrorBox message={error} onRetry={reload} /> : data && (
        <>
          <div className="stats">
            {METRICS.map((m) => (
              <Stat key={m.key} label={m.label} value={m.fmt(data.summary[m.key])}
                delta={data.otherSummary && <Delta now={data.summary[m.key]} before={data.otherSummary[m.key]} inverse={m.inverse} />}
                sub={data.otherSummary && `vs ${m.fmt(data.otherSummary[m.key])}`} />
            ))}
          </div>

          <div className="grid-2 mt">
            <div className="card">
              <div className="card-head">
                <h2>{chartTitle}</h2>
                {peak && Number(peak.revenue) > 0 && <span className="badge accent">{peakWord}: {peak.label} · {money(peak.revenue)}</span>}
              </div>
              <div className="card-pad" style={{ height: 300 }}>
                {data.series.every((pt) => Number(pt.revenue) === 0) ? <Empty title="No sales in this period" /> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.series.map((pt) => ({ ...pt, revenue: Number(pt.revenue) }))} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#ececef" />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="#8a8a93" interval="preserveStartEnd" minTickGap={14} />
                      <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="#8a8a93" tickFormatter={compact} width={44} />
                      <Tooltip cursor={{ fill: "#f4f4f5" }} formatter={(v, n, item) => [`${money(v)} · ${item.payload.orders} orders`, "Collected"]} labelStyle={{ fontWeight: 600 }} />
                      <Bar dataKey="revenue" fill="#4f46e5" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-head"><h2>Popular items</h2><span className="small muted">by quantity</span></div>
              {data.items.length === 0 ? <Empty title="No items sold yet" /> : (
                <div style={{ padding: "6px 16px 12px" }}>
                  {data.items.map((it) => (
                    <div key={it.name} style={{ padding: "8px 0" }}>
                      <div className="row between"><span><span className="muted num">{it.rank}.</span> {it.name}</span><b className="num">{it.quantity}</b></div>
                      <div className="bar" style={{ margin: "5px 0 3px" }}><i style={{ width: `${(it.quantity / maxQty) * 100}%` }} /></div>
                      <div className="small muted num">{money(it.revenue)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {data.otherSummary && (
            <div className="card mt">
              <div className="card-head"><h2>Comparison</h2><span className="small muted">{range.label} vs {other.label}</span></div>
              <div className="table-wrap">
                <table className="t">
                  <thead><tr><th>Metric</th><th className="right">{range.label}</th><th className="right">{other.label}</th><th className="right">Change</th></tr></thead>
                  <tbody>
                    {METRICS.map((m) => (
                      <tr key={m.key}>
                        <td>{m.label}</td>
                        <td className="right num"><b>{m.fmt(data.summary[m.key])}</b></td>
                        <td className="right num">{m.fmt(data.otherSummary[m.key])}</td>
                        <td className="right"><Delta now={data.summary[m.key]} before={data.otherSummary[m.key]} inverse={m.inverse} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
