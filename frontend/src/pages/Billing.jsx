import { useState } from "react";
import api from "../api/client";
import usePolling from "../hooks/usePolling";
import OrderPanel from "../components/OrderPanel";
import PayDialog from "../components/PayDialog";
import { Button, Empty, ErrorBox, Loading, PageHead, PayBadge, Stat } from "../components/ui";
import { elapsed, fmtDateTime, ktmToday, money } from "../utils/format";

const TABS = [["UNPAID", "Unpaid"], ["PARTIALLY_PAID", "Partially paid"], ["PAID", "Paid today"]];

export default function Billing() {
  const [tab, setTab] = useState("UNPAID");
  const [viewId, setViewId] = useState(null);
  const [payOrder, setPayOrder] = useState(null);

  const { data, error, loading, reload } = usePolling(async () => {
    const [owing, paid] = await Promise.all([
      api.get("/orders/billing").then((r) => r.data),
      api.get("/orders", { params: { paymentStatus: "PAID", from: ktmToday(), to: ktmToday(), size: 100 } }).then((r) => r.data.items),
    ]);
    return { owing, paid };
  }, [], 5000);

  const rows = !data ? [] : tab === "PAID" ? data.paid : data.owing.filter((o) => o.paymentStatus === tab);
  const outstanding = data ? data.owing.reduce((s, o) => s + Number(o.balance), 0) : 0;
  const count = (s) => (data ? data.owing.filter((o) => o.paymentStatus === s).length : 0);

  return (
    <>
      <PageHead title="Billing" subtitle="Collect payments and review bills" />
      <div className="stats mb">
        <Stat label="Outstanding" value={money(outstanding)} sub={`${data?.owing.length ?? 0} open bills`} />
        <Stat label="Unpaid" value={count("UNPAID")} />
        <Stat label="Partially paid" value={count("PARTIALLY_PAID")} />
        <Stat label="Paid today" value={data?.paid.length ?? 0} />
      </div>
      <div className="card">
        <div className="card-head">
          <div className="tabs">{TABS.map(([v, l]) => <button key={v} className={`tab ${tab === v ? "active" : ""}`} onClick={() => setTab(v)}>{l}</button>)}</div>
        </div>
        {loading && !data ? <Loading /> : error && !data ? <div style={{ padding: 16 }}><ErrorBox message={error} onRetry={reload} /></div> : rows.length === 0 ? (
          <Empty title={tab === "PAID" ? "No paid orders yet today" : "Nothing to collect"}>{tab === "PAID" ? "Older paid orders are in Orders." : "All bills in this group are settled."}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Order</th><th>Table</th><th>{tab === "PAID" ? "Paid at" : "Open for"}</th><th>Payment</th><th className="right">Total</th><th className="right">Paid</th><th className="right">Balance</th><th /></tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td><b>#{o.id}</b></td>
                    <td>Table {o.tableNumber}</td>
                    <td>{tab === "PAID" ? fmtDateTime(o.paidAt) : elapsed(o.createdAt)}</td>
                    <td><PayBadge status={o.paymentStatus} /></td>
                    <td className="right num">{money(o.totalAmount)}</td>
                    <td className="right num">{money(o.amountPaid)}</td>
                    <td className="right num" style={{ fontWeight: 600 }}>{money(o.balance)}</td>
                    <td className="right">
                      <Button size="sm" onClick={() => setViewId(o.id)}>View bill</Button>{" "}
                      {o.paymentStatus !== "PAID" && <Button size="sm" variant="primary" onClick={() => setPayOrder(o)}>Collect</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {viewId && <OrderPanel orderId={viewId} onClose={() => setViewId(null)} onChanged={reload} />}
      {payOrder && <PayDialog order={payOrder} onClose={() => setPayOrder(null)} onPaid={() => { setPayOrder(null); reload(); }} />}
    </>
  );
}
