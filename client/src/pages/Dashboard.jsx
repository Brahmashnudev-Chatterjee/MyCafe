import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../api";
import AnimatedNumber from "../components/AnimatedNumber";
import LoadingSkeleton from "../components/LoadingSkeleton";
import { io } from "socket.io-client";
import { apiUrl } from "../api";

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () => Promise.all([apiRequest("/orders/mine"), apiRequest("/bills/mine"), apiRequest("/bills/rewards")])
      .then(([orders, bills, rewards]) => setData({ orders: orders.orders, bills: bills.bills, wallet: rewards.wallet }))
      .catch((cause) => setError(cause.message));
    load();
    const socket = io(new URL(apiUrl).origin, { withCredentials: true });
    socket.on("order:status", load);
    socket.on("order:created", load);
    return () => socket.disconnect();
  }, []);

  const activeOrders = data?.orders.filter((order) => order.status !== "Served" && order.paymentStatus === "Pending").length || 0;
  const payableBills = data?.bills.filter((bill) => bill.status === "Generated").length || 0;
  const activeOrder = data?.orders.find((order) => order.status !== "Served" && order.paymentStatus === "Pending");
  const stages = ["Process", "Prepared", "Served"];
  const cards = data ? [
    ["Active orders", activeOrders, (value) => Math.round(value).toString()],
    ["Reward points", data.wallet.rewardPoints, (value) => Math.round(value).toLocaleString("en-IN")],
    ["Current streak", data.wallet.currentStreak, (value) => `${Math.round(value)} days`],
    ["Bills awaiting payment", payableBills, (value) => Math.round(value).toString()]
  ] : [];

  return (
    <main className="operations-page dashboard-page">
      <div className="page-heading-row"><div><h1>Welcome back, {user?.name?.split(" ")[0] || "guest"}.</h1></div></div>
      {error && <p role="alert" className="notice">{error}</p>}
      {!data ? <LoadingSkeleton lines={4} /> : <>
        <section className="kpi-grid user-kpi-grid" aria-label="Your account summary">
          {cards.map(([label, value, format]) => <article className="kpi-card" key={label}><span>{label}</span><strong><AnimatedNumber value={value} format={format} /></strong></article>)}
        </section>
        <section className="active-order-widget">
          <div className="page-heading-row"><div><h2>Active order</h2></div>{activeOrder && <span className={`status status-${activeOrder.status.toLowerCase()}`}>{activeOrder.status}</span>}</div>
          {!activeOrder ? <p className="empty-state">No orders are being prepared.</p> : <><div className="active-order-meta"><strong>{activeOrder.orderCode}</strong><span>Table {activeOrder.tableId}</span></div><ul className="active-order-items">{activeOrder.items.map((item, index) => <li key={`${item.refId}-${index}`}>{item.qty} × {item.name}</li>)}</ul><ol className="status-track active-order-track">{stages.map((stage) => <li key={stage} className={stages.indexOf(stage) <= stages.indexOf(activeOrder.status) ? "active" : ""}>{stage}</li>)}</ol></>}
        </section>
        <section className="quick-actions" aria-label="Customer actions">
          <article><h2>Order from your table</h2><p>See today’s menu and Wi-Fi offers.</p><Link className="button button-primary" to="/user/menu">Open menu</Link></article>
          <article><h2>Follow your order</h2><p>Check the status of recent orders.</p><Link className="button button-secondary" to="/user/orders">View live orders</Link></article>
          <article><h2>Your rewards</h2><p>See your points and streak progress.</p><Link className="button button-secondary" to="/user/bills">View bills & rewards</Link></article>
        </section>
      </>}
    </main>
  );
}
