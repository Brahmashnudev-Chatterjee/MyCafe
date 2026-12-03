import { useState } from "react";
import { apiRequest } from "../../api";
import { useNotifications } from "../../context/NotificationContext";

const initialForm = { name: "", email: "", phone: "", subject: "", message: "" };

export default function Enquiry() {
  const { notify } = useNotifications();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSending(true);
    try {
      const result = await apiRequest("/public/enquiries", { method: "POST", body: JSON.stringify(form) });
      notify(result.message);
      setForm(initialForm);
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="content-page enquiry-page">
      <div>
        <h1>Contact Café Rasa</h1>
        <p>Send us a question about your visit, a group booking or an event.</p>
      </div>
      <form onSubmit={submit}>
        {error && <p className="form-status error" role="alert">{error}</p>}
        <label>Name<input autoComplete="name" value={form.name} onChange={update("name")} required /></label>
        <label>Email<input type="email" autoComplete="email" value={form.email} onChange={update("email")} required /></label>
        <label>Phone<input type="tel" autoComplete="tel" value={form.phone} onChange={update("phone")} required /></label>
        <label>Subject<input value={form.subject} onChange={update("subject")} required /></label>
        <label>Message<textarea rows="5" value={form.message} onChange={update("message")} required /></label>
        <button className="button" type="submit" disabled={sending}>{sending ? "Sending…" : "Send enquiry"}</button>
      </form>
    </section>
  );
}
