import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import Layout from "./components/Layout";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Tables from "./pages/Tables";
import Orders from "./pages/Orders";
import Kitchen from "./pages/Kitchen";
import Billing from "./pages/Billing";
import MenuAdmin from "./pages/MenuAdmin";
import Staff from "./pages/Staff";

// Charts are heavy, so the dashboard loads on demand (staff never download it).
const Dashboard = lazy(() => import("./pages/Dashboard"));

function Protected({ adminOnly, children }) {
  const { user, isAdmin } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !isAdmin) return <Navigate to="/tables" replace />;
  return children;
}

export default function App() {
  const { user, checking } = useAuth();
  if (checking) return <div className="center-screen"><Loading /></div>;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Navigate to={user?.role === "ADMIN" ? "/dashboard" : "/tables"} replace />} />
        <Route path="/dashboard" element={<Protected adminOnly><Suspense fallback={<Loading />}><Dashboard /></Suspense></Protected>} />
        <Route path="/tables" element={<Tables />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/kitchen" element={<Kitchen />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/menu" element={<Protected adminOnly><MenuAdmin /></Protected>} />
        <Route path="/staff" element={<Protected adminOnly><Staff /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
