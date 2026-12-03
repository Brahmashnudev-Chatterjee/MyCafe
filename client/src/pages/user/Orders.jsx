import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { apiRequest, apiUrl } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const result = await apiRequest("/orders/mine");
      setOrders(result.orders);
    } catch (error) {
      setOrders([]);
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const socket = io(new URL(apiUrl).origin, { withCredentials: true });
    socket.on("order:status", load);
    socket.on("order:created", load);
    return () => socket.disconnect();
  }, []);

  return (
    <main className="operations-page">
      <h1>Live Orders</h1>
      {message && <p className="notice" role="alert">{message}</p>}
      {loading && <LoadingSkeleton lines={3} />}
      {!loading && orders.length === 0 && <p className="empty-state">No orders yet.</p>}
      {orders.map((order) => (
        <article className="order-card" key={order._id}>
          <div><strong>{order.orderCode}</strong><span>Table {order.tableId}</span></div>
          <ol className="status-track">
            {["Process", "Prepared", "Served"].map((status) => (
              <li className={["Process", "Prepared", "Served"].indexOf(status) <= ["Process", "Prepared", "Served"].indexOf(order.status) ? "active" : ""} key={status}>{status}</li>
            ))}
          </ol>
          <p>₹{order.totalAmount}</p>
        </article>
      ))}
    </main>
  );
}
