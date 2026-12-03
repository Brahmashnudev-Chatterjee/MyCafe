import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { apiRequest, apiUrl } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import { useNotifications } from "../../context/NotificationContext";

export default function Kitchen() {
  const { notify } = useNotifications();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState("");
  const [connected, setConnected] = useState(false);

  async function load() {
    try {
      const result = await apiRequest("/orders");
      setOrders(result.orders);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const socket = io(new URL(apiUrl).origin, { withCredentials: true });
    socket.on("connect", () => { setConnected(true); load(); });
    socket.on("disconnect", () => setConnected(false));
    socket.on("order:created", load);
    socket.on("order:status", load);
    return () => socket.disconnect();
  }, []);

  async function advance(order, status) {
    setUpdating(order._id);
    setMessage("");
    try {
      await apiRequest(`/orders/${order._id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      notify(`Order ${order.orderCode} marked ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setUpdating("");
    }
  }

  const queue = orders.filter((order) => order.status !== "Served");
  return (
    <main className="operations-page kitchen-page">
      <div className="page-heading-row"><div><h1>Kitchen Queue</h1><p className="page-intro">Mark each order prepared or served.</p></div><span className="connection-status" role="status">{connected ? "Live updates connected" : "Live updates disconnected"}</span></div>
      {message && <p role="alert" className="notice">{message}</p>}
      {loading ? <LoadingSkeleton lines={4} /> : queue.length === 0 ? <p className="empty-state">No orders are waiting in the kitchen.</p> : <div className="kitchen-grid">
        {queue.map((order) => <article className="kitchen-card" key={order._id}>
          <div className="card-heading"><strong>{order.orderCode}</strong><span className={`status status-${order.status.toLowerCase()}`}>{order.status}</span></div>
          <p>Table {order.tableId}, {order.userId?.name || "Guest"}</p><ul>{order.items.map((item, itemIndex) => <li key={`${item.refId}-${itemIndex}`}>{item.qty} × {item.name}</li>)}</ul>
          <ol className="status-track" aria-label={`Order ${order.orderCode} status`}><li className="active">Process</li><li className={order.status !== "Process" ? "active" : ""}>Prepared</li><li className={order.status === "Served" ? "active" : ""}>Served</li></ol>
          {order.status === "Process" && <button type="button" onClick={() => advance(order, "Prepared")} disabled={updating === order._id}>{updating === order._id ? "Updating…" : "Mark prepared"}</button>}
          {order.status === "Prepared" && <button type="button" onClick={() => advance(order, "Served")} disabled={updating === order._id}>{updating === order._id ? "Updating…" : "Mark served"}</button>}
        </article>)}
      </div>}
    </main>
  );
}
