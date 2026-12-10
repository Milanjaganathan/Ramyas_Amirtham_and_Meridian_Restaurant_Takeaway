import { useEffect, useRef, useState } from "react";
import { lookupOrder, isFinishedOrder } from "../hooks/useOrderSubmission";

const labels = {PLACED:"Order Received", AWAITING_CONFIRMATION:"Order Received", ACCEPTED:"Order Accepted", PREPARING:"Order Accepted — Preparing Your Food", READY:"Ready for Pickup", COLLECTED:"Order Collected", REJECTED:"Order rejected", CANCELLED:"Order Cancelled", UNCONFIRMED:"Order Not Confirmed", NO_SHOW:"Order Not Collected"};
function formatTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time not available";
  return new Date(value).toLocaleString("en-IN", {timeZone:"Asia/Kolkata", day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit", second:"2-digit"}) + " IST";
}
function CustomerOrderProgress({status}) {
  const completed = {PLACED:1, AWAITING_CONFIRMATION:1, ACCEPTED:2, PREPARING:2, READY:3, COLLECTED:4}[status];
  if (!completed) return null;
  return <ol className="customer-order-progress" aria-label="Order tracking progress">
    {["Received", "Accepted", "Ready", "Collected"].map((label,i) => <li key={label} data-complete={i < completed ? "yes" : "no"} aria-current={i === completed - 1 && status !== "COLLECTED" ? "step" : undefined}>
      <span aria-hidden="true">{i < completed ? "✓" : i + 1}</span><div><strong>{label}</strong></div>
    </li>)}
  </ol>;
}
function OrderCard({order, error}) {
  return <article className="tracking-order-card">
    <div className="tracking-order-heading"><div><small>{order.restaurant_slug === "meridian" ? "Meridian" : "Amirtham"}</small><h3>{order.order_code}</h3></div><span className="tracking-order-amount">₹{order.total}</span></div>
    <p className="tracking-order-time">Ordered: {formatTime(order.created_at)}</p>
    <p className="tracking-order-status" role="status">{labels[order.status] || order.status}</p>
    <CustomerOrderProgress status={order.status} />
    <p>{order.payment_status === "RECEIVED" ? "Payment received" : "Pay at the restaurant counter"}</p>
    {order.ready_by && ["ACCEPTED", "PREPARING"].includes(order.status) && <div className="customer-pickup-estimate"><strong>Estimated pickup time</strong><p>{formatTime(order.ready_by)}</p>{Number(order.prep_minutes) > 0 && <small>Approximately {order.prep_minutes} minutes preparation time from confirmation. This is an estimate.</small>}</div>}
    {order.status === "READY" && <p>Your food is ready. Please collect it at the restaurant counter.</p>}
    {order.status === "AWAITING_CONFIRMATION" && <p>Your order has been saved. Please wait for restaurant confirmation before collecting.</p>}
    {error && <p role="alert" className="cart-warning">{error} Showing last known status.</p>}
  </article>;
}
export default function OrderReceipt({receipts, onUpdate, storageFailed, onContinue}) {
  const [errors, setErrors] = useState({});
  const latest = useRef(receipts);
  useEffect(() => { latest.current = receipts; }, [receipts]);
  useEffect(() => {
    let active = true, timer, lastToken = null;
    // One request at a time across both restaurants. Round-robin avoids a burst
    // when many orders are active and preserves the existing credential checks.
    async function refresh() {
      if (!active) return;
      let delay = 10000;
      const pending = latest.current.filter(order => !isFinishedOrder(order));
      if (pending.length && document.visibilityState === "visible" && navigator.onLine) {
        const index = (pending.findIndex(order => order.tracking_token === lastToken) + 1) % pending.length;
        const order = pending[index];
        lastToken = order.tracking_token;
        delay = Math.max(2000, Math.ceil(10000 / pending.length));
        try {
          const data = await lookupOrder(order.restaurant_slug, {tracking_token:order.tracking_token});
          if (!data || data.tracking_token !== order.tracking_token || data.order_code !== order.order_code) throw new Error("Order status unavailable.");
          if (active) { onUpdate(data); setErrors(old => ({...old, [order.tracking_token]:""})); }
        } catch (err) { if (active) setErrors(old => ({...old, [order.tracking_token]:err.message || "Unable to check status."})); }
      }
      if (active) timer = setTimeout(refresh, delay);
    }
    timer = setTimeout(refresh, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [onUpdate]);
  const activeOrders = receipts.filter(order => !isFinishedOrder(order));
  const history = receipts.filter(isFinishedOrder);
  return <section className="takeaway-checkout tracking-orders" aria-label="My orders">
    <div className="tracking-summary"><h2>My Orders</h2><p>{activeOrders.length} active · {history.length} completed or closed</p></div>
    {storageFailed && <p role="alert" className="cart-warning">Tracking could not be saved in this browser. Keep this page open.</p>}
    {!receipts.length && <p>No orders in this browser session.</p>}
    {activeOrders.map(order => <OrderCard key={order.tracking_token} order={order} error={errors[order.tracking_token]} />)}
    {history.length > 0 && <><h3>Order History</h3>{history.map(order => <OrderCard key={order.tracking_token} order={order} error={errors[order.tracking_token]} />)}</>}
    <p className="cart-note">Orders from this browser tab are tracked here. Keep this tab open for updates. Large order lists may take longer to refresh.</p>
    <button type="button" className="primary-button" onClick={onContinue}>Continue ordering</button>
  </section>;
}
