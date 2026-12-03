import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import { useNotifications } from "../../context/NotificationContext";

const emptyOffer = { title: "", description: "", tierType: "custom", price: 0, taxRate: 5, wifiHours: 1, deviceMultiplier: 1, rewardPoints: 0, isActive: true, validUntil: "" };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function Offers() {
  const { notify } = useNotifications();
  const [offers, setOffers] = useState([]);
  const [form, setForm] = useState(emptyOffer);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    try { const { offers: result } = await apiRequest("/menu/offers"); setOffers(result); } catch (error) { setMessage(error.message); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  function update(field, numeric = false) { return (event) => setForm((current) => ({ ...current, [field]: numeric ? Number(event.target.value) : event.target.value })); }
  async function submit(event) {
    event.preventDefault(); setMessage("");
    try {
      const payload = { ...form, validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59`).toISOString() : null };
      await apiRequest(editingId ? `/menu/offers/${editingId}` : "/menu/offers", { method: editingId ? "PATCH" : "POST", body: JSON.stringify(payload) });
      setForm(emptyOffer); setEditingId(null); notify("Offer saved."); await load();
    } catch (error) { setMessage(error.message); }
  }
  function edit(offer) { setEditingId(offer._id); setForm({ ...offer, validUntil: offer.validUntil ? offer.validUntil.slice(0, 10) : "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function archive(offer) { if (!window.confirm(`Remove ${offer.title} from customer offers?`)) return; try { await apiRequest(`/menu/offers/${offer._id}`, { method: "DELETE" }); notify("Offer removed."); await load(); } catch (error) { setMessage(error.message); } }
  async function toggle(offer) { try { await apiRequest(`/menu/offers/${offer._id}`, { method: "PATCH", body: JSON.stringify({ isActive: !offer.isActive }) }); notify(offer.isActive ? "Offer deactivated." : "Offer activated."); await load(); } catch (error) { setMessage(error.message); } }
  return <main className="operations-page offers-page"><div className="page-heading-row"><div><h1>Daily Offer Management</h1><p className="page-intro">Set prices, Wi-Fi limits and availability for customer offers.</p></div></div>{message && <p className="notice" role="status">{message}</p>}
    <form className="offer-editor" onSubmit={submit}><h2>{editingId ? "Edit offer" : "Create offer"}</h2><label>Title<input value={form.title} onChange={update("title")} required /></label><label>Description<textarea rows="3" value={form.description} onChange={update("description")} /></label><div className="inline-fields"><label>Tier<select value={form.tierType} onChange={update("tierType")}><option value="tier1">Tier 1</option><option value="tier2">Tier 2</option><option value="tier3">Tier 3</option><option value="custom">Custom</option></select></label><label>Valid until<input type="date" value={form.validUntil} onChange={update("validUntil")} /></label></div><div className="inline-fields"><label>Price<input type="number" min="0" step="0.01" value={form.price} onChange={update("price", true)} required /></label><label>GST %<input type="number" min="0" max="100" step="0.01" value={form.taxRate} onChange={update("taxRate", true)} required /></label><label>Reward points<input type="number" min="0" value={form.rewardPoints} onChange={update("rewardPoints", true)} required /></label></div><div className="inline-fields"><label>Wi-Fi hours<input type="number" min="0" step="0.5" value={form.wifiHours} onChange={update("wifiHours", true)} required /></label><label>Devices<select value={form.deviceMultiplier} onChange={update("deviceMultiplier", true)}><option value={1}>1 device</option><option value={2}>2 devices</option><option value={3}>3 devices</option></select></label></div><label className="checkbox-label offer-availability-toggle"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /><span><strong>Available to customers</strong><small>Show this offer on the menu</small></span></label><div className="form-actions"><button type="submit">{editingId ? "Save offer" : "Create offer"}</button>{editingId && <button className="secondary-action" type="button" onClick={() => { setEditingId(null); setForm(emptyOffer); }}>Cancel</button>}</div></form>
    <section className="management-section"><div className="page-heading-row"><h2>All offers</h2><span>{offers.length} offer{offers.length === 1 ? "" : "s"}</span></div>{loading ? <LoadingSkeleton lines={4} /> : offers.length === 0 ? <p className="empty-state">No offers have been created.</p> : <div className="card-grid">{offers.map((offer) => <article className="operation-card offer-card" key={offer._id}><span className={`status ${offer.isActive ? "status-served" : "status-generated"}`}>{offer.isActive ? "Active" : "Inactive"}</span><h3>{offer.title}</h3><p>{offer.description}</p><strong>{money.format(offer.price)}</strong><small>GST {offer.taxRate}%, +{offer.rewardPoints} points, {offer.wifiHours}h / {offer.deviceMultiplier} device{offer.deviceMultiplier === 1 ? "" : "s"}</small><div className="card-actions"><button type="button" onClick={() => edit(offer)}>Edit</button><button className="secondary-action" type="button" onClick={() => toggle(offer)}>{offer.isActive ? "Deactivate" : "Activate"}</button><button className="secondary-action" type="button" onClick={() => archive(offer)}>Remove</button></div></article>)}</div>}</section>
  </main>;
}
