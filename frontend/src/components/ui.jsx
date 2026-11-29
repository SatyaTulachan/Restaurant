import { useEffect, useRef } from "react";
import { X, Loader2 } from "lucide-react";
import { label } from "../utils/format";

export function Spinner() { return <div className="spinner" aria-label="Loading" />; }

export function Loading({ text = "Loading…" }) {
  return <div className="empty row" style={{ justifyContent: "center" }}><Spinner /> {text}</div>;
}

export function Empty({ title, children }) {
  return <div className="empty"><b>{title}</b>{children}</div>;
}

export function ErrorBox({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="notice" style={{ background: "var(--red-soft)", color: "var(--red)" }}>
      {message} {onRetry && <button className="btn btn-sm" onClick={onRetry} style={{ marginLeft: 8 }}>Retry</button>}
    </div>
  );
}

export function PageHead({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      <div className="row wrap">{children}</div>
    </div>
  );
}

export function Button({ variant, size, busy, children, className = "", ...rest }) {
  const cls = ["btn", variant && `btn-${variant}`, size && `btn-${size}`, className].filter(Boolean).join(" ");
  return (
    <button className={cls} disabled={busy || rest.disabled} {...rest}>
      {busy && <Loader2 size={14} className="spin-icon" style={{ animation: "spin 0.7s linear infinite" }} />}
      {children}
    </button>
  );
}

export function Field({ label: text, children, className = "" }) {
  return <div className={`field ${className}`}><label>{text}</label>{children}</div>;
}

const ORDER_TONE = { PENDING: "amber", PREPARING: "blue", READY: "accent", SERVED: "green", CANCELLED: "red" };
const PAY_TONE = { UNPAID: "amber", PARTIALLY_PAID: "blue", PAID: "green" };
const TABLE_TONE = { AVAILABLE: "green", OCCUPIED: "blue", AWAITING_PAYMENT: "amber" };

export const OrderBadge = ({ status }) => <span className={`badge ${ORDER_TONE[status] || ""}`}>{label(status)}</span>;
export const PayBadge = ({ status }) => <span className={`badge ${PAY_TONE[status] || ""}`}>{label(status)}</span>;
export const TableBadge = ({ status }) => <span className={`badge ${TABLE_TONE[status] || ""}`}>{label(status)}</span>;

// Only the topmost dialog reacts to Escape, so closing a nested dialog doesn't close its parent too.
const dialogStack = [];
function useEscape(onClose) {
  const id = useRef(Symbol("dialog"));
  useEffect(() => {
    const me = id.current;
    dialogStack.push(me);
    const onKey = (e) => e.key === "Escape" && dialogStack[dialogStack.length - 1] === me && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      dialogStack.splice(dialogStack.indexOf(me), 1);
    };
  }, [onClose]);
}

export function Modal({ title, onClose, children, footer, wide, bare }) {
  useEscape(onClose);
  return (
    <div className="overlay center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        {bare ? children : <div className="modal-body">{children}</div>}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ title, onClose, children, footer }) {
  useEscape(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="drawer" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ title, message, confirmLabel = "Confirm", danger, busy, onConfirm, onClose, children }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Back</Button>
          <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <p>{message}</p>
      {children}
    </Modal>
  );
}

export function Stat({ label: text, value, sub, delta }) {
  return (
    <div className="card stat">
      <div className="stat-label">{text}</div>
      <div className="stat-value">{value}</div>
      <div className="small muted row" style={{ gap: 6, minHeight: 18 }}>
        {delta}
        {sub}
      </div>
    </div>
  );
}
