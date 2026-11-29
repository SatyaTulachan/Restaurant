import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import MenuPicker from "./MenuPicker";
import { Button } from "./ui";
import { money } from "../utils/format";

/** Menu on the left, cart on the right. Used for new orders and for adding food to an open order. */
export default function OrderComposer({ submitLabel, withNotes, busy, onSubmit }) {
  const [cart, setCart] = useState([]); // [{item, quantity}]
  const [notes, setNotes] = useState("");

  const counts = Object.fromEntries(cart.map((l) => [l.item.id, l.quantity]));
  const total = cart.reduce((s, l) => s + Number(l.item.price) * l.quantity, 0);
  const count = cart.reduce((s, l) => s + l.quantity, 0);

  function add(item) {
    setCart((c) => {
      const found = c.find((l) => l.item.id === item.id);
      if (found) return c.map((l) => (l.item.id === item.id ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l));
      return [...c, { item, quantity: 1 }];
    });
  }
  const change = (id, d) =>
    setCart((c) => c.map((l) => (l.item.id === id ? { ...l, quantity: Math.max(1, Math.min(99, l.quantity + d)) } : l)));
  const remove = (id) => setCart((c) => c.filter((l) => l.item.id !== id));

  return (
    <div className="split">
      <div className="pane"><MenuPicker onPick={add} counts={counts} /></div>
      <div className="pane col" style={{ gap: 0 }}>
        <h3 style={{ marginBottom: 6 }}>{cart.length ? `New items (${count})` : "New items"}</h3>
        {cart.length === 0 && <p className="muted" style={{ padding: "16px 0" }}>Tap dishes to add them.</p>}
        {cart.map((l) => (
          <div className="line" key={l.item.id}>
            <div className="grow">
              <div style={{ fontWeight: 500 }}>{l.item.name}</div>
              <div className="small muted num">{money(l.item.price)} each</div>
            </div>
            <div className="qty">
              <button onClick={() => change(l.item.id, -1)} disabled={l.quantity <= 1} aria-label="Less"><Minus size={14} /></button>
              <span>{l.quantity}</span>
              <button onClick={() => change(l.item.id, 1)} aria-label="More"><Plus size={14} /></button>
            </div>
            <button className="btn btn-ghost btn-icon" onClick={() => remove(l.item.id)} aria-label="Remove"><Trash2 size={15} /></button>
          </div>
        ))}
        {withNotes && cart.length > 0 && (
          <div className="field" style={{ marginTop: 12 }}>
            <label>Special instructions (shown to the kitchen)</label>
            <textarea className="textarea" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. no chili, extra spicy achar" />
          </div>
        )}
        <div className="totals">
          <div className="row between grand"><span>Total</span><span className="num">{money(total)}</span></div>
        </div>
        <Button
          variant="primary" size="lg" busy={busy} disabled={cart.length === 0}
          onClick={() => onSubmit({ items: cart.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })), notes: notes.trim() || null })}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
