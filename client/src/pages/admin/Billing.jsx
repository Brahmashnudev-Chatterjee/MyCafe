import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { apiRequest, apiUrl } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import { useNotifications } from "../../context/NotificationContext";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function Billing() {
  const { notify } = useNotifications();
  const [customers, setCustomers] = useState([]);
  const [bills, setBills] = useState([]);
  const [voucher, setVoucher] = useState({});
  const [orderHistory, setOrderHistory] = useState({});
  const [loadingHistory, setLoadingHistory] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [{ customers: result }, { bills: allBills }] = await Promise.all([apiRequest("/bills/pending-customers"), apiRequest("/bills")]);
      setCustomers(result);
      setBills(allBills);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function generate(customer) {
    setMessage("");
    setBusy(`generate-${customer._id}`);
    try {
      await apiRequest(`/bills/customers/${customer._id}/generate`, { method: "POST", body: JSON.stringify({ redeemStreakVoucher: voucher[customer._id] ?? Boolean(customer.voucherRequested) }) });
      notify(`Bill generated for ${customer.name}.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy("");
    }
  }

  async function markCashPaid(bill) {
    setMessage("");
    setBusy(`pay-${bill._id}`);
    try {
      await apiRequest(`/bills/${bill._id}/pay`, { method: "POST", body: JSON.stringify({ paymentMethod: "Cash" }) });
      setMessage(`${bill.invoiceNumber} is now marked paid by cash.`);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy("");
    }
  }

  async function toggleHistory(customer) {
    if (orderHistory[customer._id]) {
      setOrderHistory((current) => ({ ...current, [customer._id]: null }));
      return;
    }
    setLoadingHistory(customer._id);
    try {
      const { orders } = await apiRequest(`/bills/customers/${customer._id}/orders`);
      setOrderHistory((current) => ({ ...current, [customer._id]: orders }));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoadingHistory("");
    }
  }

  async function download(bill) {
    try {
      const response = await fetch(`${apiUrl}/bills/${bill._id}/invoice`, { credentials: "include" });
      if (!response.ok) throw new Error("Unable to download invoice");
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
    <main className="operations-page billing-page">
      <div className="page-heading-row"><div><h1>Consolidated Billing</h1><p className="page-intro">Group served orders into a bill, record cash payments and download invoices.</p></div></div>
      {message && <p role="status" className="notice">{message}</p>}
      {loading ? <LoadingSkeleton lines={5} /> : <>
        <section className="management-section"><div className="page-heading-row"><h2>Customers awaiting a bill</h2><span>{customers.length} customer{customers.length === 1 ? "" : "s"}</span></div>
          {customers.length === 0 ? <p className="empty-state">No served orders are waiting for a bill.</p> : <div className="billing-customers">{customers.map((customer) => <article className="bill-card" key={customer._id}>
            <h3>{customer.name}</h3><p>{customer.email}</p><p>{customer.count} served order{customer.count === 1 ? "" : "s"}, {money.format(customer.total)}</p>
            <label className="checkbox-label"><input type="checkbox" checked={voucher[customer._id] ?? Boolean(customer.voucherRequested)} onChange={(event) => setVoucher({ ...voucher, [customer._id]: event.target.checked })} /> Redeem the customer-requested streak voucher when this account is eligible</label>
            <div className="card-actions"><button type="button" onClick={() => generate(customer)} disabled={busy === `generate-${customer._id}`}>{busy === `generate-${customer._id}` ? "Generating…" : "Generate bill"}</button><button className="secondary-action" type="button" onClick={() => toggleHistory(customer)}>{orderHistory[customer._id] ? "Hide history" : "View order history"}</button></div>
            <AnimatePresence>{orderHistory[customer._id] && <motion.div className="order-history" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>{orderHistory[customer._id].map((order) => <p key={order._id}><strong>{order.orderCode}</strong><span>{new Date(order.createdAt).toLocaleString()}</span><span>{order.status}, {order.paymentStatus}, {money.format(order.totalAmount)}</span></p>)}</motion.div>}</AnimatePresence>
            {loadingHistory === customer._id && <LoadingSkeleton compact lines={2} />}
          </article>)}</div>}
        </section>
        <section className="management-section"><div className="page-heading-row"><h2>Generated invoices</h2><span>{bills.length} bill{bills.length === 1 ? "" : "s"}</span></div>
          {bills.length === 0 ? <p className="empty-state">No bills have been generated yet.</p> : <div className="billing-customers">{bills.map((bill) => <article className="bill-card" key={bill._id}><h3>{bill.invoiceNumber}</h3><p>{bill.userId?.name || "Customer"}, {money.format(bill.finalPayable)}</p><span className={`status status-${bill.status.toLowerCase()}`}>{bill.status}</span><div className="card-actions">{bill.status === "Generated" ? <button type="button" onClick={() => markCashPaid(bill)} disabled={busy === `pay-${bill._id}`}>{busy === `pay-${bill._id}` ? "Saving…" : "Mark cash paid"}</button> : <button type="button" onClick={() => download(bill)}>Download PDF invoice</button>}</div></article>)}</div>}
        </section>
      </>}
    </main>
  );
}
