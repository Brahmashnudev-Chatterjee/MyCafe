import { useEffect, useState } from "react";
import { apiRequest, apiUrl } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import Modal from "../../components/Modal";
import { useNotifications } from "../../context/NotificationContext";

export default function Users() {
  const { notify } = useNotifications();
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editing, setEditing] = useState(null);
  const [pendingRole, setPendingRole] = useState(null);
  const [message, setMessage] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyUser, setHistoryUser] = useState(null);
  const [history, setHistory] = useState(null);

  async function load() {
    try {
      const { users: result } = await apiRequest(`/admin/users?q=${encodeURIComponent(query)}&includeInactive=${includeInactive}`);
      setUsers(result);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [query, includeInactive]);

  async function saveUser(event) {
    event.preventDefault();
    setDialogError("");
    try {
      await apiRequest(`/admin/users/${editing._id}`, { method: "PATCH", body: JSON.stringify({ name: editing.name, phone: editing.phone }) });
      setEditing(null);
      notify("Customer updated.");
      await load();
    } catch (error) {
      setDialogError(error.message);
    }
  }

  async function changeRole() {
    setDialogError("");
    try {
      await apiRequest(`/admin/users/${pendingRole.user._id}/role`, { method: "PATCH", body: JSON.stringify({ role: pendingRole.role }) });
      setPendingRole(null);
      notify(`Role updated. ${pendingRole.user.name}'s active sessions have been revoked.`);
      await load();
    } catch (error) {
      setDialogError(error.message);
    }
  }

  async function deactivate(user) {
    if (!window.confirm(`Deactivate ${user.name}? They will no longer be able to sign in.`)) return;
    try {
      await apiRequest(`/admin/users/${user._id}`, { method: "DELETE" });
      notify("Customer deactivated.");
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function openHistory(user) {
    setDialogError("");
    setHistoryUser(user);
    setHistory(null);
    try {
      const result = await apiRequest(`/bills/customers/${user._id}/history`);
      setHistory(result);
    } catch (error) {
      setMessage(error.message);
      setHistoryUser(null);
    }
  }

  async function downloadInvoice(bill) {
    try {
      const response = await fetch(`${apiUrl}/bills/${bill._id}/invoice`, { credentials: "include" });
      if (!response.ok) throw new Error("Invoice is not available yet");
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${bill.invoiceNumber}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main className="operations-page">
      <h1>User Management</h1><p className="page-intro">Search customer accounts, review order history and manage access.</p>
      {message && <p role="status" className="notice">{message}</p>}
      <div className="user-toolbar">
        <label>Search customers<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email or phone" /></label>
        <label className="checkbox-label"><input type="checkbox" checked={includeInactive} onChange={(event) => setIncludeInactive(event.target.checked)} /> Include inactive</label>
      </div>
      {loading ? <LoadingSkeleton lines={4} /> : users.length === 0 ? <p className="empty-state">No customer accounts match this search.</p> : <div className="table-scroll" tabIndex={0} role="region" aria-label="Customer accounts table"><table><thead><tr><th>Customer</th><th>Phone</th><th>Role</th><th>Visits</th><th>Lifetime Spend</th><th>Actions</th></tr></thead>
        <tbody>{users.map((user) => <tr key={user._id}>
          <td>{user.name}<small>{user.email}</small>{!user.isActive && <strong className="inactive-label">Inactive</strong>}</td>
          <td>{user.phone}</td><td>{user.role}</td><td>{user.visitCount}</td><td>₹{user.totalSpent.toFixed(2)}</td>
          <td className="table-actions">
            {user.isActive && <button type="button" onClick={(event) => { event.currentTarget.focus(); setDialogError(""); setEditing({ _id: user._id, name: user.name, phone: user.phone }); }}>Edit</button>}
            <button type="button" onClick={(event) => { event.currentTarget.focus(); openHistory(user); }}>Order history</button>
            {user.isActive && <button type="button" onClick={(event) => { event.currentTarget.focus(); setDialogError(""); setPendingRole({ user, role: user.role === "admin" ? "user" : "admin" }); }}>{user.role === "admin" ? "Revoke Admin" : "Make Admin"}</button>}
            {user.isActive && <button type="button" onClick={() => deactivate(user)}>Deactivate</button>}
          </td>
        </tr>)}</tbody>
      </table></div>}

      {editing && <Modal labelledBy="edit-user-title" onClose={() => setEditing(null)}><form className="modal-form" onSubmit={saveUser}>
        <h2 id="edit-user-title">Edit customer details</h2>
        {dialogError && <p role="alert" className="notice">{dialogError}</p>}
        <label>Name<input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} required /></label>
        <label>Phone<input value={editing.phone} onChange={(event) => setEditing({ ...editing, phone: event.target.value })} required /></label>
        <div className="modal-actions"><button type="submit">Save changes</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div>
      </form></Modal>}

      {pendingRole && <Modal labelledBy="role-warning-title" onClose={() => setPendingRole(null)}>
        <h2 id="role-warning-title">Confirm privilege change</h2>
        {dialogError && <p role="alert" className="notice">{dialogError}</p>}
        <p>You are about to {pendingRole.role === "admin" ? "promote" : "revoke admin access for"} <strong>{pendingRole.user.name}</strong>.</p>
        <p>{pendingRole.role === "admin" ? "Admins can access customer data, billing and operational settings." : "They will lose admin permissions and active sessions will be revoked."}</p>
        <div className="modal-actions"><button type="button" onClick={changeRole}>Confirm role change</button><button type="button" onClick={() => setPendingRole(null)}>Cancel</button></div>
      </Modal>}
      {historyUser && <Modal className="history-modal" labelledBy="history-title" onClose={() => setHistoryUser(null)}><div className="page-heading-row"><div><h2 id="history-title">{historyUser.name}'s order history</h2><p>{historyUser.visitCount} visits, ₹{historyUser.totalSpent.toFixed(2)} lifetime spend</p></div><button type="button" onClick={() => setHistoryUser(null)}>Close</button></div>{!history ? <LoadingSkeleton compact lines={3} /> : <><h3>Orders</h3>{history.orders.length === 0 ? <p>No orders yet.</p> : <div className="history-list">{history.orders.map((order) => <article key={order._id}><strong>{order.orderCode}</strong><span>{new Date(order.createdAt).toLocaleString()}, Table {order.tableId}</span><span>{order.status}, {order.paymentStatus}, ₹{order.totalAmount.toFixed(2)}</span></article>)}</div>}<h3>Invoices</h3>{history.bills.length === 0 ? <p>No invoices yet.</p> : <div className="history-list">{history.bills.map((bill) => <article key={bill._id}><strong>{bill.invoiceNumber}</strong><span>{bill.status}, ₹{bill.finalPayable.toFixed(2)}</span>{bill.status === "Paid" && <button type="button" onClick={() => downloadInvoice(bill)}>Download PDF</button>}</article>)}</div>}</>}</Modal>}
    </main>
  );
}
