import { useMemo, useState } from "react";
import api from "../api/client";
import usePolling from "../hooks/usePolling";
import OrderPanel from "../components/OrderPanel";
import { Button, Empty, ErrorBox, Field, Loading, OrderBadge, PageHead, PayBadge } from "../components/ui";
import { fmtDateTime, ktmToday, money } from "../utils/format";

const STATUS_TABS = [
  ["", "All"], ["PENDING", "Pending"], ["PREPARING", "Preparing"], ["READY", "Ready"], ["SERVED", "Served"], ["CANCELLED", "Cancelled"],
];
const SIZE = 25;

export default function Orders() {
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [orderId, setOrderId] = useState("");
  const [tableId, setTableId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);

  const tables = usePolling(() => api.get("/tables").then((r) => r.data), [], 0);
  const params = useMemo(() => {
    const p = { page, size: SIZE };
    if (status) p.status = status;
    if (paymentStatus) p.paymentStatus = paymentStatus;
    if (/^\d+$/.test(orderId)) p.orderId = orderId;
    if (tableId) p.tableId = tableId;
    if (from) p.from = from;
    if (to) p.to = to;
    return p;
  }, [status, paymentStatus, orderId, tableId, from, to, page]);

  const { data, error, loading, reload } = usePolling(() => api.get("/orders", { params }).then((r) => r.data), [JSON.stringify(params)], 8000);

  const set = (setter) => (e) => { setter(e.target.value); setPage(0); };
  const reset = () => { setStatus(""); setPaymentStatus(""); setOrderId(""); setTableId(""); setFrom(""); setTo(""); setPage(0); };
  const pages = data ? Math.max(1, Math.ceil(data.total / SIZE)) : 1;

  return (
    <>
      <PageHead title="Orders" subtitle="Every order, including cancelled ones. History is never deleted." />
      <div className="card">
        <div className="card-head">
          <div className="tabs">
            {STATUS_TABS.map(([v, l]) => (
              <button key={v} className={`tab ${status === v ? "active" : ""}`} onClick={() => { setStatus(v); setPage(0); }}>{l}</button>
            ))}
          </div>
        </div>
        <div className="filters">
          <Field label="Order #"><input className="input sm" inputMode="numeric" placeholder="e.g. 42" value={orderId} onChange={set(setOrderId)} /></Field>
          <Field label="Table">
            <select className="select sm" value={tableId} onChange={set(setTableId)}>
              <option value="">All tables</option>
              {(tables.data || []).map((t) => <option key={t.id} value={t.id}>Table {t.tableNumber}</option>)}
            </select>
          </Field>
          <Field label="Payment">
            <select className="select sm" value={paymentStatus} onChange={set(setPaymentStatus)}>
              <option value="">Any</option><option value="UNPAID">Unpaid</option><option value="PARTIALLY_PAID">Partially paid</option><option value="PAID">Paid</option>
            </select>
          </Field>
          <Field label="From"><input className="input sm" type="date" value={from} max={to || undefined} onChange={set(setFrom)} /></Field>
          <Field label="To"><input className="input sm" type="date" value={to} min={from || undefined} onChange={set(setTo)} /></Field>
          <Button size="sm" onClick={() => { setFrom(ktmToday()); setTo(ktmToday()); setPage(0); }}>Today</Button>
          <Button size="sm" variant="ghost" onClick={reset}>Clear</Button>
        </div>

        {loading && !data ? <Loading /> : error && !data ? <div style={{ padding: 16 }}><ErrorBox message={error} onRetry={reload} /></div> : data.items.length === 0 ? (
          <Empty title="No orders match">Try clearing a filter.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Order</th><th>Table</th><th>Created</th><th>Items</th><th>Status</th><th>Payment</th><th className="right">Total</th><th className="right">Paid</th></tr></thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.id} className="click" onClick={() => setOpenId(o.id)} style={o.status === "CANCELLED" ? { opacity: 0.7 } : undefined}>
                    <td><b>#{o.id}</b></td>
                    <td>Table {o.tableNumber}</td>
                    <td>{fmtDateTime(o.createdAt)}</td>
                    <td>{o.itemCount}</td>
                    <td><OrderBadge status={o.status} /></td>
                    <td><PayBadge status={o.paymentStatus} /></td>
                    <td className="right num" style={o.status === "CANCELLED" ? { textDecoration: "line-through" } : undefined}>{money(o.totalAmount)}</td>
                    <td className="right num">{money(o.amountPaid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > SIZE && (
          <div className="pager">
            <span className="small muted">{data.total} orders · page {page + 1} of {pages}</span>
            <div className="row"><Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
          </div>
        )}
      </div>
      {openId && <OrderPanel orderId={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </>
  );
}
