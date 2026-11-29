import { useState } from "react";
import api, { errorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { Button, Field, Modal } from "./ui";

export default function ChangePassword({ onClose }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const mismatch = confirm && next !== confirm;

  async function save() {
    setBusy(true); setError(null);
    try {
      await api.put("/auth/password", { currentPassword: current, newPassword: next });
      toast.success("Password changed");
      onClose();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  return (
    <Modal title="Change password" onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={busy} disabled={!current || next.length < 6 || next !== confirm} onClick={save}>Update password</Button></>}>
      <div className="col" style={{ gap: 12 }}>
        <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus /></Field>
        <Field label="New password (min 6 characters)"><input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Field label="Confirm new password"><input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
        {mismatch && <div className="error-text">Passwords don't match.</div>}
        {error && <div className="error-text">{error}</div>}
      </div>
    </Modal>
  );
}
