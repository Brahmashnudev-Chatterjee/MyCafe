import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { useNotifications } from "../../context/NotificationContext";

export default function Enquiries() {
  const { notify } = useNotifications();
  const [enquiries, setEnquiries] = useState([]);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const query = filter ? `?status=${filter}` : "";
    const { enquiries: entries } = await apiRequest(`/admin/enquiries${query}`);
    setEnquiries(entries);
  }

  useEffect(() => { load().catch((error) => setMessage(error.message)).finally(() => setLoading(false)); }, [filter]);

  async function setStatus(enquiry, status) {
    try {
      await apiRequest(`/admin/enquiries/${enquiry._id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      notify(status === "Resolved" ? "Enquiry resolved." : "Enquiry reopened.");
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main className="operations-page">
      <h1>Enquiry Inbox</h1><p className="page-intro">View new messages and reopen or resolve enquiries.</p>
      {message && <p role="alert" className="notice">{message}</p>}
      <label className="inbox-filter">Filter<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All enquiries</option><option value="New">New</option><option value="Resolved">Resolved</option></select></label>
      {!loading && enquiries.length === 0 && <p className="empty-state">No enquiries match this filter.</p>}
      <div className="enquiry-list">{enquiries.map((enquiry) => <article key={enquiry._id}>
        <div className="page-heading-row"><h2>{enquiry.subject}</h2><span className={`status status-${enquiry.status.toLowerCase()}`}>{enquiry.status}</span></div>
        <p><strong>{enquiry.name}</strong>, <a href={`mailto:${enquiry.email}`}>{enquiry.email}</a>, {enquiry.phone}</p>
        <p>{enquiry.message}</p><small>{new Date(enquiry.createdAt).toLocaleString()}</small>
        <button type="button" onClick={() => setStatus(enquiry, enquiry.status === "New" ? "Resolved" : "New")}>{enquiry.status === "New" ? "Mark resolved" : "Reopen"}</button>
      </article>)}</div>
    </main>
  );
}
