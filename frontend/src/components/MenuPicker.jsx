import { useMemo, useState } from "react";
import { Search, UtensilsCrossed } from "lucide-react";
import api from "../api/client";
import usePolling from "../hooks/usePolling";
import { money } from "../utils/format";
import { ErrorBox, Loading } from "./ui";

/** Category chips + searchable dish grid. Refreshes so a dish turned off by the owner stops being orderable. */
export default function MenuPicker({ onPick, counts = {} }) {
  const { data, error, loading, reload } = usePolling(async () => {
    const [cats, items] = await Promise.all([api.get("/categories"), api.get("/menu-items")]);
    return { cats: cats.data, items: items.data };
  }, [], 15000);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");

  const items = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.items.filter(
      (i) => (cat === "all" || i.category?.id === cat) && (!needle || i.name.toLowerCase().includes(needle))
    );
  }, [data, cat, q]);

  if (loading && !data) return <Loading />;
  if (!data) return <ErrorBox message={error} onRetry={reload} />;

  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <div style={{ position: "relative", flex: 1 }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: 9, color: "var(--text-3)" }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="chips">
        <button className={`chip ${cat === "all" ? "active" : ""}`} onClick={() => setCat("all")}>All</button>
        {data.cats.map((c) => (
          <button key={c.id} className={`chip ${cat === c.id ? "active" : ""}`} onClick={() => setCat(c.id)}>{c.name}</button>
        ))}
      </div>
      {items.length === 0 ? (
        <div className="empty">No dishes found</div>
      ) : (
        <div className="menu-grid">
          {items.map((i) => (
            <button key={i.id} className="dish" disabled={!i.available} onClick={() => onPick(i)}>
              <div className="dish-img">
                {i.imageUrl ? <img src={i.imageUrl} alt="" loading="lazy" /> : <UtensilsCrossed size={20} />}
              </div>
              <div className="dish-body">
                <div className="dish-name">{i.name}</div>
                <div className="row between small">
                  <span className="num">{money(i.price)}</span>
                  {!i.available ? <span className="badge red">Unavailable</span> : counts[i.id] ? <span className="badge accent">×{counts[i.id]}</span> : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
