import { useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import api, { errorMessage } from "../api/client";
import usePolling from "../hooks/usePolling";
import { useToast } from "../context/ToastContext";
import OrderComposer from "./OrderComposer";
import PayDialog from "./PayDialog";
import { Button, Confirm, ErrorBox, Loading, Modal, OrderBadge, PayBadge } from "./ui";
import { elapsed, fmtDateTime, money } from "../utils/format";

const NEXT = {
  PENDING: { status: "PREPARING", label: "Start preparing" },
  PREPARING: { status: "READY", label: "Mark ready" },
  READY: { status: "SERVED", label: "Mark served" },
};

/** Full view of one order: edit items, kitchen status, pay, cancel, payments and change history. */
export default function OrderPanel({ orderId, onClose, onChanged }) {
  const toast = useToast();
  const { data: order, error, setData, reload } = usePolling(() => api.get(`/orders/${orderId}`).then((r) => r.data), [orderId], 5000);
  const [extra, setExtra] = useState({ payments: [], history: [] });
  const [mode, setMode] = useState("view"); // view | add
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const signature = order && `${order.status}|${order.totalAmount}|${order.amountPaid}|${order.items.length}`;
  useEffect(() => {
    if (!order) return;
    Promise.all([api.get(`/orders/${orderId}/payments`), api.get(`/orders/${orderId}/history`)])
      .then(([p, h]) => setExtra({ payments: p.data, history: h.data }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, signature]);

  async function run(fn, successMsg) {
    setBusy(true);
    try {
      const res = await fn();
      if (res?.data) setData(res.data);
      if (successMsg) toast.success(successMsg);
      onChanged?.();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      reload();
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!order) {
    return (
      <Modal title="Order" onClose={onClose}>
        {error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />}
      </Modal>
    );
  }

  const cancelled = order.status === "CANCELLED";
  const editable = !cancelled && order.paymentStatus === "UNPAID";
  const next = NEXT[order.status];
  const canPay = !cancelled && order.paymentStatus !== "PAID";

  const addItems = async (payload) => {
    const ok = await run(() => api.post(`/orders/${orderId}/items`, { items: payload.items }), "Items added. The kitchen has been updated.");
    if (ok) setMode("view");
  };

  const title = (
    <span className="row">
      Table {order.tableNumber} · Order #{order.id} <OrderBadge status={order.status} /> <PayBadge status={order.paymentStatus} />
    </span>
  );

  return (
    <Modal title={title} wide bare onClose={onClose}>
      {mode === "add" ? (
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
          <div className="row between" style={{ padding: "10px 18px", borderBottom: "1px solid var(--border)" }}>
            <span className="muted">Adding food to order #{order.id}</span>
            <Button size="sm" onClick={() => setMode("view")}>Back to order</Button>
          </div>
          <OrderComposer submitLabel="Add to order" busy={busy} onSubmit={addItems} />
        </div>
      ) : (
        <div className="split">
          <div className="pane">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h3>Items</h3>
              {editable && <Button size="sm" onClick={() => setMode("add")}><Plus size={14} /> Add items</Button>}
            </div>
            {!editable && !cancelled && <div className="notice info" style={{ marginBottom: 8 }}>Payment has started, so this order can no longer be edited.</div>}
            {cancelled && <div className="notice" style={{ background: "var(--red-soft)", color: "var(--red)", marginBottom: 8 }}>
              Cancelled {fmtDateTime(order.cancelledAt)} by {order.cancelledBy}{order.cancelReason ? ` · ${order.cancelReason}` : ""}
            </div>}
            {order.items.map((i) => (
              <div className="line" key={i.id}>
                <div className="grow">
                  <div style={{ fontWeight: 500 }}>{i.name}</div>
                  <div className="small muted num">{money(i.unitPrice)} each</div>
                </div>
                {editable ? (
                  <div className="qty">
                    <button disabled={busy || i.quantity <= 1} aria-label="Less"
                      onClick={() => run(() => api.patch(`/orders/${orderId}/items/${i.id}`, { quantity: i.quantity - 1 }))}><Minus size={14} /></button>
                    <span>{i.quantity}</span>
                    <button disabled={busy || i.quantity >= 99} aria-label="More"
                      onClick={() => run(() => api.patch(`/orders/${orderId}/items/${i.id}`, { quantity: i.quantity + 1 }))}><Plus size={14} /></button>
                  </div>
                ) : <span className="num">×{i.quantity}</span>}
                <div className="num right" style={{ minWidth: 80, fontWeight: 500 }}>{money(i.lineTotal)}</div>
                {editable && (
                  <button className="btn btn-ghost btn-icon" disabled={busy || order.items.length === 1}
                    title={order.items.length === 1 ? "Cancel the order instead" : "Remove item"} aria-label="Remove item"
                    onClick={() => run(() => api.delete(`/orders/${orderId}/items/${i.id}`))}><Trash2 size={15} /></button>
                )}
              </div>
            ))}
            {order.notes && <div className="ticket-note" style={{ marginTop: 10 }}>Note: {order.notes}</div>}
          </div>

          <div className="pane col" style={{ gap: 14 }}>
            <div>
              <div className="totals">
                <div className="row between"><span className="muted">Total</span><span className="num grand">{money(order.totalAmount)}</span></div>
                <div className="row between"><span className="muted">Paid</span><span className="num">{money(order.amountPaid)}</span></div>
                <div className="row between"><span className="muted">Balance</span><span className="num" style={{ fontWeight: 600 }}>{money(order.balance)}</span></div>
              </div>
              <div className="col">
                {canPay && <Button variant="primary" size="lg" onClick={() => setPaying(true)} disabled={busy}>Record payment</Button>}
                {next && <Button onClick={() => run(() => api.patch(`/orders/${orderId}/status`, null, { params: { status: next.status } }))} busy={busy}>{next.label}</Button>}
                {editable && <Button variant="danger" onClick={() => setCancelling(true)} disabled={busy}>Cancel order</Button>}
              </div>
            </div>

            <div>
              <h3 style={{ marginBottom: 8 }}>Details</h3>
              <div className="small col" style={{ gap: 4 }}>
                <div className="row between"><span className="muted">Created</span><span>{fmtDateTime(order.createdAt)}</span></div>
                <div className="row between"><span className="muted">By</span><span>{order.createdBy || "—"}</span></div>
                {!cancelled && order.paymentStatus !== "PAID" && <div className="row between"><span className="muted">Open for</span><span>{elapsed(order.createdAt)}</span></div>}
                {order.paidAt && <div className="row between"><span className="muted">Paid</span><span>{fmtDateTime(order.paidAt)}</span></div>}
              </div>
            </div>

            <div>
              <h3 style={{ marginBottom: 8 }}>Payments</h3>
              {extra.payments.length === 0 ? <p className="small muted">No payments yet.</p> : extra.payments.map((p) => (
                <div key={p.id} className="row between small" style={{ padding: "3px 0" }}>
                  <span>{fmtDateTime(p.paidAt)} · {p.method.toLowerCase()} · {p.receivedBy}</span>
                  <span className="num">{money(p.amount)}</span>
                </div>
              ))}
            </div>

            <div>
              <h3 style={{ marginBottom: 8 }}>History</h3>
              <div className="timeline">
                {[...extra.history].reverse().map((h) => (
                  <div className="timeline-item" key={h.id}>
                    <span className="dot" />
                    <div>
                      <div>{h.details || h.action}</div>
                      <div className="small muted">{fmtDateTime(h.createdAt)} · {h.performedBy}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {paying && (
        <PayDialog order={order} onClose={() => setPaying(false)}
          onPaid={(o) => { setData(o); setPaying(false); onChanged?.(); }} />
      )}
      {cancelling && (
        <Confirm title={`Cancel order #${order.id}?`} danger busy={busy} confirmLabel="Cancel order"
          message="The order stays in history but is removed from the kitchen, the table is freed, and it won't count as sales."
          onClose={() => setCancelling(false)}
          onConfirm={async () => { if (await run(() => api.post(`/orders/${orderId}/cancel`, { reason }), "Order cancelled")) setCancelling(false); }}>
          <div className="field" style={{ marginTop: 12 }}>
            <label>Reason (optional)</label>
            <input className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. customer left" />
          </div>
        </Confirm>
      )}
    </Modal>
  );
}
