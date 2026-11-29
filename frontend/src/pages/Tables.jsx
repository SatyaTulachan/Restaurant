import { useState } from "react";
import { Plus } from "lucide-react";
import api, { errorMessage } from "../api/client";
import usePolling from "../hooks/usePolling";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import TableOrderModal from "../components/TableOrderModal";
import { Button, Confirm, Empty, ErrorBox, Field, Loading, Modal, PageHead, TableBadge } from "../components/ui";
import { elapsed, money } from "../utils/format";

export default function Tables() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data: tables, error, loading, reload } = usePolling(() => api.get("/tables").then((r) => r.data), [], 5000);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null); // table object | {} for new
  const [deleting, setDeleting] = useState(null);

  const selected = tables?.find((t) => t.id === selectedId);
  const counts = (tables || []).reduce((m, t) => ({ ...m, [t.status]: (m[t.status] || 0) + 1 }), {});

  return (
    <>
      <PageHead title="Tables" subtitle="Tap a table to take or edit its order">
        <span className="badge green">{counts.AVAILABLE || 0} available</span>
        <span className="badge blue">{counts.OCCUPIED || 0} occupied</span>
        <span className="badge amber">{counts.AWAITING_PAYMENT || 0} awaiting payment</span>
        {isAdmin && <Button onClick={() => setEditing({})}><Plus size={15} /> Add table</Button>}
      </PageHead>

      {loading && !tables ? <Loading /> : error && !tables ? <ErrorBox message={error} onRetry={reload} /> : tables.length === 0 ? (
        <div className="card"><Empty title="No tables yet">{isAdmin ? "Add your first table to start taking orders." : "Ask the owner to add tables."}</Empty></div>
      ) : (
        <div className="floor">
          {tables.map((t) => {
            const o = t.activeOrder;
            return (
              <button key={t.id} className={`tcard ${t.status === "OCCUPIED" ? "occupied" : t.status === "AWAITING_PAYMENT" ? "awaiting" : ""}`} onClick={() => setSelectedId(t.id)}>
                <div className="row between">
                  <span className="tcard-num">{t.tableNumber}</span>
                  <span className="small muted">{t.capacity} seats</span>
                </div>
                <TableBadge status={t.status} />
                <div className="tcard-meta small">
                  {o ? (
                    <>
                      <div className="row between"><span className="muted">Order #{o.id}</span><b className="num">{money(o.totalAmount)}</b></div>
                      <div className="muted">{elapsed(o.createdAt)} · {o.itemCount} items</div>
                    </>
                  ) : <span className="muted">Free</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selected && <TableOrderModal key={selected.id} table={selected} onClose={() => setSelectedId(null)} onChanged={reload} />}

      {isAdmin && tables?.length > 0 && (
        <div className="card mt">
          <div className="card-head"><h2>Manage tables</h2></div>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Table</th><th>Seats</th><th>Status</th><th /></tr></thead>
              <tbody>
                {tables.map((t) => (
                  <tr key={t.id}>
                    <td>Table {t.tableNumber}</td><td>{t.capacity}</td><td><TableBadge status={t.status} /></td>
                    <td className="right">
                      <Button size="sm" onClick={() => setEditing(t)}>Edit</Button>{" "}
                      <Button size="sm" variant="danger" onClick={() => setDeleting(t)}>Delete</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && <TableForm table={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {deleting && (
        <Confirm title={`Delete table ${deleting.tableNumber}?`} danger confirmLabel="Delete" onClose={() => setDeleting(null)}
          message="Tables that have order history can't be deleted."
          onConfirm={async () => {
            try { await api.delete(`/tables/${deleting.id}`); toast.success("Table deleted"); setDeleting(null); reload(); }
            catch (e) { toast.error(errorMessage(e)); setDeleting(null); }
          }} />
      )}
    </>
  );
}

function TableForm({ table, onClose, onSaved }) {
  const toast = useToast();
  const [number, setNumber] = useState(table.tableNumber ?? "");
  const [capacity, setCapacity] = useState(table.capacity ?? 4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      const body = { tableNumber: Number(number), capacity: Number(capacity) };
      if (table.id) await api.put(`/tables/${table.id}`, body); else await api.post("/tables", body);
      toast.success("Table saved");
      onSaved();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={table.id ? `Edit table ${table.tableNumber}` : "Add table"} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!number || !capacity} onClick={save}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Table number"><input className="input" type="number" min="1" value={number} onChange={(e) => setNumber(e.target.value)} autoFocus /></Field>
        <Field label="Seats"><input className="input" type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} /></Field>
        {error && <div className="error-text full">{error}</div>}
      </div>
    </Modal>
  );
}
