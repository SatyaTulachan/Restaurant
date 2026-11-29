import { useRef, useState } from "react";
import { Plus, UtensilsCrossed } from "lucide-react";
import api, { errorMessage } from "../api/client";
import usePolling from "../hooks/usePolling";
import { useToast } from "../context/ToastContext";
import { Button, Confirm, Empty, ErrorBox, Field, Loading, Modal, PageHead } from "../components/ui";
import { money } from "../utils/format";

export default function MenuAdmin() {
  const toast = useToast();
  const { data, error, loading, reload } = usePolling(async () => {
    const [cats, items] = await Promise.all([
      api.get("/categories", { params: { includeInactive: true } }),
      api.get("/menu-items", { params: { includeInactive: true } }),
    ]);
    return { cats: cats.data, items: items.data };
  }, [], 0);
  const [catFilter, setCatFilter] = useState("all");
  const [itemForm, setItemForm] = useState(null);
  const [catForm, setCatForm] = useState(null);
  const [del, setDel] = useState(null); // {kind, row}

  async function toggleAvailable(item) {
    try { await api.patch(`/menu-items/${item.id}/availability`, null, { params: { available: !item.available } }); reload(); }
    catch (e) { toast.error(errorMessage(e)); }
  }

  async function confirmDelete() {
    try {
      const url = del.kind === "item" ? `/menu-items/${del.row.id}` : `/categories/${del.row.id}`;
      const res = await api.delete(url);
      toast.success(res.data.result === "DELETED" ? "Deleted" : "It's used in past orders, so it was deactivated instead");
      setDel(null); reload();
    } catch (e) { toast.error(errorMessage(e)); setDel(null); }
  }

  const restore = async (item) => {
    try {
      await api.put(`/menu-items/${item.id}`, { ...item, active: true, available: true }, { params: { categoryId: item.category.id } });
      reload();
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const items = data ? data.items.filter((i) => catFilter === "all" || i.category?.id === catFilter) : [];

  return (
    <>
      <PageHead title="Menu" subtitle="Price changes only affect new orders. Past orders keep the price they were sold at.">
        <Button onClick={() => setCatForm({})}>Add category</Button>
        <Button variant="primary" onClick={() => setItemForm({})} disabled={!data?.cats.some((c) => c.active)}><Plus size={15} /> Add dish</Button>
      </PageHead>

      {loading && !data ? <Loading /> : error && !data ? <ErrorBox message={error} onRetry={reload} /> : (
        <div className="grid-2" style={{ gridTemplateColumns: "260px 1fr", alignItems: "start" }}>
          <div className="card">
            <div className="card-head"><h2>Categories</h2></div>
            <div className="col" style={{ padding: 8, gap: 2 }}>
              <button className={`btn btn-ghost ${catFilter === "all" ? "active" : ""}`} style={{ justifyContent: "space-between", background: catFilter === "all" ? "var(--accent-soft)" : undefined }} onClick={() => setCatFilter("all")}>
                <span>All dishes</span><span className="muted">{data.items.length}</span>
              </button>
              {data.cats.map((c) => (
                <div key={c.id} className="row" style={{ gap: 2 }}>
                  <button className="btn btn-ghost grow" style={{ justifyContent: "space-between", background: catFilter === c.id ? "var(--accent-soft)" : undefined, opacity: c.active ? 1 : 0.55 }} onClick={() => setCatFilter(c.id)}>
                    <span>{c.name}{!c.active && " (off)"}</span><span className="muted">{data.items.filter((i) => i.category?.id === c.id).length}</span>
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setCatForm(c)}>Edit</button>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            {items.length === 0 ? <Empty title="No dishes here yet">Add a dish to start building the menu.</Empty> : (
              <div className="table-wrap">
                <table className="t">
                  <thead><tr><th>Dish</th><th>Category</th><th className="right">Price</th><th>Available</th><th /></tr></thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id} style={{ opacity: i.active ? 1 : 0.55 }}>
                        <td>
                          <div className="row">
                            <div className="thumb">{i.imageUrl ? <img src={i.imageUrl} alt="" /> : <UtensilsCrossed size={16} />}</div>
                            <div><b>{i.name}</b>{!i.active && <span className="badge red" style={{ marginLeft: 6 }}>Retired</span>}
                              {i.description && <div className="small muted">{i.description}</div>}</div>
                          </div>
                        </td>
                        <td>{i.category?.name}</td>
                        <td className="right num">{money(i.price)}</td>
                        <td>{i.active && <label className="check"><input type="checkbox" checked={i.available} onChange={() => toggleAvailable(i)} /> <span className="small">{i.available ? "On" : "Off"}</span></label>}</td>
                        <td className="right">
                          {i.active ? <><Button size="sm" onClick={() => setItemForm(i)}>Edit</Button>{" "}<Button size="sm" variant="danger" onClick={() => setDel({ kind: "item", row: i })}>Remove</Button></>
                            : <Button size="sm" onClick={() => restore(i)}>Restore</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {itemForm && <ItemForm item={itemForm} cats={data.cats.filter((c) => c.active)} onClose={() => setItemForm(null)} onSaved={() => { setItemForm(null); reload(); }} />}
      {catForm && <CategoryForm cat={catForm} onClose={() => setCatForm(null)} onSaved={() => { setCatForm(null); reload(); }} onDelete={(c) => { setCatForm(null); setDel({ kind: "cat", row: c }); }} />}
      {del && (
        <Confirm title={`Remove “${del.row.name}”?`} danger confirmLabel="Remove" onClose={() => setDel(null)} onConfirm={confirmDelete}
          message="If it appears in past orders it is retired instead of deleted, so history stays correct." />
      )}
    </>
  );
}

function ItemForm({ item, cats, onClose, onSaved }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const isNew = !item.id;
  const [name, setName] = useState(item.name || "");
  const [description, setDescription] = useState(item.description || "");
  const [price, setPrice] = useState(item.price ?? "");
  const [categoryId, setCategoryId] = useState(item.category?.id ?? cats[0]?.id ?? "");
  const [available, setAvailable] = useState(item.available ?? true);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      const body = { name, description: description || null, price: Number(price), available, active: item.active ?? true };
      const res = isNew
        ? await api.post("/menu-items", body, { params: { categoryId } })
        : await api.put(`/menu-items/${item.id}`, body, { params: { categoryId } });
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/menu-items/${res.data.id}/image`, fd);
      }
      toast.success("Dish saved");
      onSaved();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={isNew ? "Add dish" : `Edit ${item.name}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!name.trim() || !(Number(price) > 0) || !categoryId} onClick={save}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Name" className="full"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Category">
          <select className="select" value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Price (Rs)"><input className="input" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
        <Field label="Description" className="full"><textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Photo (JPEG, PNG or WebP, up to 5 MB)" className="full">
          <div className="row">
            {(item.imageUrl || file) && <div className="thumb">{file ? <img src={URL.createObjectURL(file)} alt="" /> : <img src={item.imageUrl} alt="" />}</div>}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
        </Field>
        <label className="check full"><input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> Available to order</label>
        {error && <div className="error-text full">{error}</div>}
      </div>
    </Modal>
  );
}

function CategoryForm({ cat, onClose, onSaved, onDelete }) {
  const toast = useToast();
  const isNew = !cat.id;
  const [name, setName] = useState(cat.name || "");
  const [active, setActive] = useState(cat.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      if (isNew) await api.post("/categories", { name });
      else await api.put(`/categories/${cat.id}`, { name, active });
      toast.success("Category saved");
      onSaved();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title={isNew ? "Add category" : "Edit category"} onClose={onClose}
      footer={<>
        {!isNew && <Button variant="danger" onClick={() => onDelete(cat)} style={{ marginRight: "auto" }}>Remove</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" busy={busy} disabled={!name.trim()} onClick={save}>Save</Button>
      </>}>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        {!isNew && <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible on the menu</label>}
        {error && <div className="error-text">{error}</div>}
      </div>
    </Modal>
  );
}
