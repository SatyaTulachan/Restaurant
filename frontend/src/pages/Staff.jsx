import { useState } from "react";
import { Plus } from "lucide-react";
import api, { errorMessage } from "../api/client";
import usePolling from "../hooks/usePolling";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button, ErrorBox, Field, Loading, Modal, PageHead } from "../components/ui";

export default function Staff() {
  const { user } = useAuth();
  const { data, error, loading, reload } = usePolling(() => api.get("/users").then((r) => r.data), [], 0);
  const [editing, setEditing] = useState(null);

  return (
    <>
      <PageHead title="Staff" subtitle="Accounts for your team. Accounts are deactivated, never deleted, so order history keeps its names.">
        <Button variant="primary" onClick={() => setEditing({})}><Plus size={15} /> Add staff</Button>
      </PageHead>
      <div className="card">
        {loading && !data ? <Loading /> : error && !data ? <div style={{ padding: 16 }}><ErrorBox message={error} onRetry={reload} /></div> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.map((u) => (
                  <tr key={u.id}>
                    <td><b>{u.fullName}</b>{u.username === user.username && <span className="muted"> (you)</span>}</td>
                    <td>{u.username}</td>
                    <td><span className={`badge ${u.role === "ADMIN" ? "accent" : ""}`}>{u.role === "ADMIN" ? "Admin" : "Staff"}</span></td>
                    <td><span className={`badge ${u.active ? "green" : "red"}`}>{u.active ? "Active" : "Deactivated"}</span></td>
                    <td className="right"><Button size="sm" onClick={() => setEditing(u)}>Edit</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing && <UserForm user={editing} self={editing.username === user.username} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function UserForm({ user, self, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !user.id;
  const [username, setUsername] = useState(user.username || "");
  const [fullName, setFullName] = useState(user.fullName || "");
  const [role, setRole] = useState(user.role || "STAFF");
  const [active, setActive] = useState(user.active ?? true);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      if (isNew) await api.post("/users", { username, password, fullName, role });
      else await api.put(`/users/${user.id}`, { fullName, role, active, newPassword: password || null });
      toast.success(isNew ? "Account created" : "Account updated");
      onSaved();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  const valid = fullName.trim() && (isNew ? username.length >= 3 && password.length >= 6 : !password || password.length >= 6);

  return (
    <Modal title={isNew ? "Add staff account" : `Edit ${user.fullName}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!valid} onClick={save}>Save</Button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Full name"><input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus /></Field>
        {isNew && <Field label="Username"><input className="input" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} /></Field>}
        <Field label={isNew ? "Password (min 6 characters)" : "New password (leave blank to keep)"}>
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Role">
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)} disabled={self}>
            <option value="STAFF">Staff (orders, kitchen, billing)</option>
            <option value="ADMIN">Admin (everything, including sales)</option>
          </select>
        </Field>
        {!isNew && (
          <label className="check"><input type="checkbox" checked={active} disabled={self} onChange={(e) => setActive(e.target.checked)} /> Account is active</label>
        )}
        {error && <div className="error-text">{error}</div>}
      </div>
    </Modal>
  );
}
