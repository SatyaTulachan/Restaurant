import { useState } from "react";
import api, { errorMessage } from "../api/client";
import usePolling from "../hooks/usePolling";
import { useToast } from "../context/ToastContext";
import { Button, ErrorBox, Loading, PageHead } from "../components/ui";
import { elapsed, elapsedMinutes, fmtTime } from "../utils/format";

const COLUMNS = [
  { status: "PENDING", title: "New", action: { to: "PREPARING", label: "Start preparing" } },
  { status: "PREPARING", title: "Preparing", action: { to: "READY", label: "Mark ready" } },
  { status: "READY", title: "Ready to serve", action: { to: "SERVED", label: "Mark served" } },
];

export default function Kitchen() {
  const toast = useToast();
  const { data, error, loading, reload } = usePolling(() => api.get("/orders/kitchen").then((r) => r.data), [], 4000);
  const [busyId, setBusyId] = useState(null);

  async function advance(order, to) {
    setBusyId(order.id);
    try {
      await api.patch(`/orders/${order.id}/status`, null, { params: { status: to } });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
      reload();
    }
  }

  return (
    <>
      <PageHead title="Kitchen" subtitle="Live queue · refreshes every few seconds">
        <span className="badge blue">{data?.length ?? 0} active</span>
      </PageHead>
      {loading && !data ? <Loading /> : error && !data ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="board">
          {COLUMNS.map((col) => {
            const orders = data.filter((o) => o.status === col.status);
            return (
              <div className="board-col" key={col.status}>
                <div className="board-head"><span>{col.title}</span><span className="badge">{orders.length}</span></div>
                {orders.length === 0 && <div className="empty small">Nothing here</div>}
                {orders.map((o) => {
                  const late = col.status !== "READY" && elapsedMinutes(o.createdAt) >= 20;
                  return (
                    <div key={o.id} className={`ticket ${late ? "late" : ""}`}>
                      <div className="row between">
                        <b style={{ fontSize: 16 }}>Table {o.tableNumber}</b>
                        <span className={`badge ${late ? "red" : ""}`}>{elapsed(o.createdAt)}</span>
                      </div>
                      <div className="small muted">Order #{o.id} · {fmtTime(o.createdAt)}</div>
                      <ul>{o.items.map((i) => <li key={i.id}><b>{i.quantity}×</b><span>{i.name}</span></li>)}</ul>
                      {o.notes && <div className="ticket-note">{o.notes}</div>}
                      <Button variant="primary" className="btn-block" busy={busyId === o.id} onClick={() => advance(o, col.action.to)}>{col.action.label}</Button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
