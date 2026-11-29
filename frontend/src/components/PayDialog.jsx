import { useRef, useState } from "react";
import api, { errorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { Button, Field, Modal } from "./ui";
import { money, uuid } from "../utils/format";

/** Records a full or partial payment. The idempotency key is created once per dialog, so a double click can't pay twice. */
export default function PayDialog({ order, onClose, onPaid }) {
  const toast = useToast();
  const key = useRef(uuid());
  const balance = Number(order.balance);
  const [amount, setAmount] = useState(String(balance));
  const [method, setMethod] = useState("CASH");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0 && value <= balance + 0.001 && /^\d+(\.\d{1,2})?$/.test(amount);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post(`/orders/${order.id}/payments`, { amount: value, method, idempotencyKey: key.current });
      toast.success(res.data.paymentStatus === "PAID" ? `Order #${order.id} fully paid` : "Partial payment recorded");
      onPaid(res.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Record payment · Order #${order.id}`}
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!valid} onClick={submit}>Record {valid ? money(value) : "payment"}</Button></>}
    >
      <div className="col" style={{ gap: 14 }}>
        <div className="row between"><span className="muted">Total</span><span className="num">{money(order.totalAmount)}</span></div>
        <div className="row between"><span className="muted">Already paid</span><span className="num">{money(order.amountPaid)}</span></div>
        <div className="row between" style={{ fontWeight: 600 }}><span>Balance due</span><span className="num">{money(balance)}</span></div>
        <Field label="Amount received (Rs)">
          <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <div className="row">
          <Button size="sm" onClick={() => setAmount(String(balance))}>Full balance</Button>
          {balance >= 2 && <Button size="sm" onClick={() => setAmount(String(Math.round((balance / 2) * 100) / 100))}>Half</Button>}
        </div>
        <Field label="Method">
          <select className="select" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="ONLINE">Online / QR</option>
          </select>
        </Field>
        {amount && !valid && <div className="error-text">Enter an amount between 0.01 and {money(balance)}.</div>}
        {error && <div className="error-text">{error}</div>}
      </div>
    </Modal>
  );
}
