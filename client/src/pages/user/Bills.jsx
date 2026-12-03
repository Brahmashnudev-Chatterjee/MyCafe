import Modal from "../../components/Modal";
import { useEffect, useState } from "react";
import { apiRequest, apiUrl } from "../../api";
import LoadingSkeleton from "../../components/LoadingSkeleton";
import { useNotifications } from "../../context/NotificationContext";

export default function Bills() {
  const { notify } = useNotifications();
  const [bills, setBills] = useState([]);
  const [wallet, setWallet] = useState({ rewardPoints: 0, currentStreak: 0 });
  const [program, setProgram] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState("");
  const [payment, setPayment] = useState(null);

  async function load() {
    try {
      const [{ bills: result }, rewards] = await Promise.all([
        apiRequest("/bills/mine"),
        apiRequest("/bills/rewards")
      ]);
      setBills(result);
      setWallet(rewards.wallet);
      setTransactions(rewards.transactions);
      setProgram(rewards.program);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function pay(bill) {
    setMessage("");
    setPaying(bill._id);
    try {
      const result = await apiRequest(`/bills/${bill._id}/pay`, {
        method: "POST",
        body: JSON.stringify({ paymentMethod: "DemoOnline" })
      });
      notify(`Payment complete. ${result.pointsEarned} reward points earned.`);
      setPayment(null);
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPaying("");
    }
  }

  async function openPayment(bill) {
    setPayment({ bill, details: null });
    try {
      const details = await apiRequest(`/bills/${bill._id}/details`);
      setPayment((current) => current?.bill._id === bill._id ? { bill, details } : current);
    } catch (error) {
      setPayment((current) => current?.bill._id === bill._id ? null : current);
      setMessage(error.message);
    }
  }

  async function download(bill) {
    const response = await fetch(`${apiUrl}/bills/${bill._id}/invoice`, { credentials: "include" });
    if (!response.ok) {
      setMessage("Unable to download invoice");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${bill.invoiceNumber}.pdf`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="operations-page">
      <h1>Bills & Rewards</h1>
      {message && <p role="status" className="notice">{message}</p>}
      {loading ? <LoadingSkeleton lines={4} /> : <><section className="reward-wallet">
        <article><span>Points balance</span><strong>{wallet.rewardPoints}</strong></article>
        <article><span>Offer streak</span><strong>{wallet.currentStreak} / {program?.daysRequired ?? "—"} days</strong></article>
        <article><span>Super Order Voucher</span><strong>{program?.voucherEligible ? "Ready" : "In progress"}</strong></article>
      </section>
      {transactions.length > 0 && <details className="reward-history"><summary>Rewards ledger</summary>{transactions.map((transaction) => <p key={transaction._id}>{transaction.type}: {transaction.points} pts, {transaction.description}</p>)}</details>}
      {bills.length === 0 && <p>No bills yet. Served orders will appear here after the café generates your bill.</p>}
      <div className="bill-list">
        {bills.map((bill) => (
          <article className="bill-card" key={bill._id}>
            <div><h2>{bill.invoiceNumber}</h2><span>{new Date(bill.createdAt).toLocaleDateString()}</span></div>
            <p>Subtotal ₹{bill.subtotal.toFixed(2)}, GST ₹{bill.taxTotal.toFixed(2)}</p>
            {bill.discountApplied > 0 && <p>Streak voucher −₹{bill.discountApplied.toFixed(2)}, {bill.pointsRedeemed} points redeemed</p>}
            <strong>Payable ₹{bill.finalPayable.toFixed(2)}</strong>
            <span className={`status status-${bill.status.toLowerCase()}`}>{bill.status}</span>
            {bill.status === "Generated"
              ? <button type="button" disabled={paying === bill._id} onClick={(event) => { event.currentTarget.focus(); openPayment(bill); }}>Pay now (Demo)</button>
              : <button type="button" onClick={() => download(bill)}>Download invoice PDF</button>}
          </article>
        ))}
      </div>
      </>}
      {payment && <PaymentDialog payment={payment} message={message} onClose={() => setPayment(null)} onConfirm={() => pay(payment.bill)} paying={paying === payment.bill._id} />}
    </main>
  );
}

function PaymentDialog({ payment, message, onClose, onConfirm, paying }) {
  const bill = payment.details?.bill || payment.bill;
  const items = payment.details?.orders.flatMap((order) => order.items) || [];
  return (
    <Modal className="payment-modal" labelledBy="payment-title" describedBy="payment-notice"
      onClose={() => { if (!paying) onClose(); }}>
      <h2 id="payment-title">Confirm payment</h2>
      <p id="payment-notice" className="payment-notice">Demo payment. No money will be charged.</p>
      {message && <p role="alert" className="notice">{message}</p>}
      {payment.details ? <>
        <div className="payment-lines">
          {items.map((item, index) => (
            <p key={`${item.refId}-${index}`}><span>{item.qty} × {item.name}</span><strong>₹{(item.unitPrice * item.qty).toFixed(2)}</strong></p>
          ))}
        </div>
        <div className="payment-totals">
          <p><span>Subtotal</span><strong>₹{bill.subtotal.toFixed(2)}</strong></p>
          <p><span>GST</span><strong>₹{bill.taxTotal.toFixed(2)}</strong></p>
          {bill.discountApplied > 0 && <p><span>Streak discount</span><strong>−₹{bill.discountApplied.toFixed(2)}</strong></p>}
          <p className="cart-total"><span>Total payable</span><strong>₹{bill.finalPayable.toFixed(2)}</strong></p>
        </div>
      </> : <LoadingSkeleton compact label="Loading bill details" />}
      <div className="modal-actions">
        {payment.details && <button type="button" disabled={paying} onClick={onConfirm}>{paying ? "Processing…" : "Confirm & Pay Now"}</button>}
        <button type="button" className="secondary-action" disabled={paying} onClick={onClose}>Cancel</button>
      </div>
    </Modal>
  );
}
