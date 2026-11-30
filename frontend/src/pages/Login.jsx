import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { errorMessage } from "../api/client";
import { Button, Field } from "../components/ui";

export default function Login() {
  const { user, login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.role === "ADMIN" ? "/dashboard" : "/tables"} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login-card col" style={{ gap: 16 }} onSubmit={submit}>
        <div>
          <img src="/logo.png" alt="Logo" className="brand-logo" style={{ marginBottom: 14, width: 44, height: 44 }} />
          <h1>Sign in</h1>
          <p className="muted">Sundhara Thakali Chulho</p>
        </div>
        <Field label="Username">
          <input className="input" autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <div className="error-text">{error}</div>}
        <Button variant="primary" size="lg" busy={busy} disabled={!username || !password} type="submit">Sign in</Button>
      </form>
    </div>
  );
}
