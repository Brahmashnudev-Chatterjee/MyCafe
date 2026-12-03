import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import { useOrderCart } from "../../context/OrderCartContext";
import { useNotifications } from "../../context/NotificationContext";
import LoadingSkeleton from "../../components/LoadingSkeleton";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function Cart() {
  const { cart, increment, decrement, clearCart } = useOrderCart();
  const { notify } = useNotifications();
  const [program, setProgram] = useState(null);
  const [tableId, setTableId] = useState("");
  const [redeemStreakVoucher, setRedeemStreakVoucher] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);
  const [placedOrder, setPlacedOrder] = useState("");

  useEffect(() => {
    apiRequest("/bills/rewards")
      .then((rewards) => setProgram(rewards.program))
      // Reward data is optional for checkout.  A transient reward lookup
      // must not look like an order failure or leave an unrelated error in
      // the customer's cart.
      .catch(() => setProgram(null))
      .finally(() => setLoading(false));
  }, []);

  const totals = useMemo(() => cart.reduce((summary, item) => {
    const lineSubtotal = item.price * item.qty;
    summary.subtotal += lineSubtotal;
    summary.tax += lineSubtotal * (item.taxRate / 100);
    summary.points += item.rewardPoints * item.qty;
    return summary;
  }, { subtotal: 0, tax: 0, points: 0 }), [cart]);

  async function checkout() {
    if (checkingOut || !tableId.trim() || cart.length === 0) return;
    setMessage("");
    setCheckingOut(true);
    try {
      const result = await apiRequest("/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          tableId,
          idempotencyKey: crypto.randomUUID(),
          redeemStreakVoucher,
          items: cart.map(({ itemType, refId, qty }) => ({ itemType, refId, qty }))
        })
      });
      clearCart();
      setRedeemStreakVoucher(false);
      setPlacedOrder(result.order.orderCode);
      notify(`Order ${result.order.orderCode} was sent to the kitchen.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setCheckingOut(false);
    }
  }

  return <main className="operations-page customer-cart-page">
    <div className="page-heading-row"><div><h1>Review & place your order</h1><p className="page-intro">Check your items and enter the table ID before placing the order.</p></div><Link className="button button-secondary" to="/user/menu">Continue browsing menu</Link></div>
    {message && <p role="status" className="notice">{message}</p>}
    {loading && <LoadingSkeleton compact lines={2} />}
    {cart.length === 0 ? <section className="empty-state cart-empty">
      {placedOrder ? <><p>Order {placedOrder} was sent to the kitchen.</p><Link className="button" to="/user/orders">Track your order</Link></> :
        <><h2>Your table order is empty</h2><p>Choose items from the menu or daily offers.</p><Link className="button" to="/user/menu">Browse menu & offers</Link></>}
    </section> : <div className="cart-checkout-layout">
      <section className="cart-items" aria-label="Items in your table order">
        {cart.map((item) => <motion.article className="cart-line" layout key={`${item.itemType}-${item.refId}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -12 }}>
          <div><h2>{item.name}</h2><p>GST {item.taxRate}%{item.rewardPoints > 0 && `, ${item.rewardPoints * item.qty} reward points`}</p><strong>{money.format(item.price * item.qty)}</strong></div>
          <QuantityControls item={item} increment={increment} decrement={decrement} />
        </motion.article>)}
      </section>
      <form className="cart-panel checkout-panel" aria-label="Place table order" onSubmit={(event) => { event.preventDefault(); checkout(); }}>
        <h2>Order summary</h2>
        <p><span>Subtotal</span><strong>{money.format(totals.subtotal)}</strong></p>
        <p><span>Estimated GST</span><strong>{money.format(totals.tax)}</strong></p>
        <p><span>Estimated points</span><strong>+{totals.points}</strong></p>
        <p className="cart-total"><span>Estimated total</span><strong>{money.format(totals.subtotal + totals.tax)}</strong></p>
        {program?.voucherEligible && <label className="checkbox-label voucher-toggle"><input type="checkbox" checked={redeemStreakVoucher} onChange={(event) => setRedeemStreakVoucher(event.target.checked)} /> Use your {program.pointsRequired}-point {program.daysRequired}-day streak voucher when this bill is generated</label>}
        <label>Table ID<input value={tableId} onChange={(event) => setTableId(event.target.value)} placeholder="T-04" required /></label>
        <button type="submit" disabled={!tableId.trim() || checkingOut}>{checkingOut ? "Placing order…" : "Place order"}</button>
      </form>
    </div>}
  </main>;
}

function QuantityControls({ item, increment, decrement }) {
  return <div className="quantity-controls" aria-label={`Quantity for ${item.name}`}>
    <div className="quantity-stepper">
      <button type="button" className="quantity-button" aria-label={`Remove one ${item.name}`} onClick={() => decrement(item.itemType, item.refId)} disabled={item.qty <= 0}>-</button>
      <output aria-live="polite" aria-label={`${item.name} quantity`}>{item.qty}</output>
      <button type="button" className="quantity-button is-add" aria-label={`Add one ${item.name}`} onClick={() => increment(item.itemType, item.refId)}>+</button>
    </div>
  </div>;
}
