import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ChefHat, ClipboardList, LayoutDashboard, LayoutGrid, LogOut, Menu, Receipt, UserCog, UtensilsCrossed } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ChangePassword from "./ChangePassword";
import { fmtDate, ktmToday } from "../utils/format";

const OPERATIONS = [
  { to: "/tables", label: "Tables", icon: LayoutGrid },
  { to: "/orders", label: "Orders", icon: ClipboardList },
  { to: "/kitchen", label: "Kitchen", icon: ChefHat },
  { to: "/billing", label: "Billing", icon: Receipt },
];
const ADMIN = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/menu", label: "Menu", icon: UtensilsCrossed },
  { to: "/staff", label: "Staff", icon: UserCog },
];

const TITLES = {
  "/dashboard": "Dashboard", "/tables": "Tables", "/orders": "Orders", "/kitchen": "Kitchen",
  "/billing": "Billing", "/menu": "Menu", "/staff": "Staff",
};

export default function Layout() {
  const { user, logout, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const { pathname } = useLocation();
  const initials = user.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  const link = (n) => (
    <NavLink key={n.to} to={n.to} onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? "active" : "")}>
      <n.icon size={17} /> {n.label}
    </NavLink>
  );

  return (
    <div className="app">
      <div className={`scrim ${open ? "open" : ""}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <img src="/logo.png" alt="Logo" className="brand-logo" />
          <div>
            <div className="brand-name">Sundhara Thakali</div>
            <div className="brand-sub">Restaurant management</div>
          </div>
        </div>
        <nav className="nav">
          {isAdmin && <div className="nav-label">Owner</div>}
          {isAdmin && ADMIN.slice(0, 1).map(link)}
          <div className="nav-label">Operations</div>
          {OPERATIONS.map(link)}
          {isAdmin && <div className="nav-label">Manage</div>}
          {isAdmin && ADMIN.slice(1).map(link)}
        </nav>
        <div className="sidebar-foot">
          <div className="row" style={{ padding: "0 4px 10px" }}>
            <div className="avatar">{initials}</div>
            <div className="grow">
              <div style={{ fontWeight: 500, lineHeight: 1.2 }}>{user.fullName}</div>
              <div className="small muted">{isAdmin ? "Admin" : "Staff"}</div>
            </div>
          </div>
          <button className="btn btn-block btn-ghost" onClick={() => setChangingPw(true)}>Change password</button>
          <button className="btn btn-block" onClick={logout}><LogOut size={15} /> Sign out</button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button className="btn btn-icon menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
          <strong>{TITLES[pathname] || ""}</strong>
          <span className="muted small" style={{ marginLeft: "auto" }}>{fmtDate(ktmToday())} · Kathmandu</span>
        </header>
        <main className="content"><Outlet /></main>
      </div>
      {changingPw && <ChangePassword onClose={() => setChangingPw(false)} />}
    </div>
  );
}
