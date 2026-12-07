import { useEffect, useState } from "react";
import { lookupOrder } from "../hooks/useOrderSubmission";

const labels = {PLACED:"Order Received", AWAITING_CONFIRMATION:"Order Received", ACCEPTED:"Order Accepted", PREPARING:"Order Accepted — Preparing Your Food", READY:"Ready for Pickup", COLLECTED:"Order Collected", REJECTED:"Order rejected", CANCELLED:"Order Cancelled", UNCONFIRMED:"Order Not Confirmed", NO_SHOW:"Order Not Collected"};
const terminal = new Set(["COLLECTED", "REJECTED", "CANCELLED", "NO_SHOW"]);
function CustomerOrderProgress({ status }) {
  const completed = {PLACED:1, AWAITING_CONFIRMATION:1, ACCEPTED:2, PREPARING:2, READY:3, COLLECTED:3}[status];
  if (!completed) return null;
  const stages = ["Order Received", "Order Accepted", "Ready for Pickup"];
  const details = ["Your order has reached the restaurant.", "The restaurant has confirmed your order.", "Your food is ready to collect."];
  return <ol className="customer-order-progress" aria-label="Order tracking progress">
    {stages.map((label, i) => <li key={label} data-complete={i < completed ? "yes" : "no"} aria-current={i === completed - 1 && status !== "COLLECTED" ? "step" : undefined}>
      <span aria-hidden="true">{i < completed ? "✓" : i + 1}</span>
      <div><strong>{label}</strong><small>{i < completed ? details[i] : "Pending"}</small></div>
    </li>)}
  </ol>;
}

export default function OrderReceipt({ receipt }) {
  const [current, setCurrent] = useState(receipt);
  const [error, setError] = useState("");
  const finished = terminal.has(current.status);
  useEffect(() => {
    if (finished) return;
    let active = true, running = false;
    async function refresh() {
      if (!active || running || document.visibilityState !== "visible" || !navigator.onLine) return;
      running = true;
      try {
        const data = await lookupOrder(receipt.restaurant_slug, {tracking_token: receipt.tracking_token});
        if (active) { if (!data) throw new Error("Order status unavailable."); setCurrent(data); setError(""); }
      } catch (err) { if (active) setError(err.message); }
      finally { running = false; }
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => { active = false; clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("online", refresh); };
  }, [receipt.restaurant_slug, receipt.tracking_token, finished]);
  return <div className="takeaway-checkout" aria-live="polite">
    <h3>Track Your Order</h3>
    <h2>{labels[current.status] || current.status}</h2>
    <CustomerOrderProgress status={current.status} />
    <p>Order ID: <strong>{current.order_code}</strong></p>
      <p>Amount: ₹{current.total}</p>
      <p>{current.payment_status === "RECEIVED" ? "Payment received" : "Pay at the restaurant counter"}</p>
      {current.ready_by && ["ACCEPTED", "PREPARING"].includes(current.status) && <div className="customer-pickup-estimate"><strong>Estimated pickup time</strong><p>{new Date(current.ready_by).toLocaleString("en-IN", {timeZone:"Asia/Kolkata", day:"numeric", month:"short", hour:"numeric", minute:"2-digit"})} IST</p>{Number(current.prep_minutes) > 0 && <small>Approximately {current.prep_minutes} minutes preparation time from confirmation. This is an estimate, not a countdown.</small>}</div>}
      {current.status === "READY" && <p>Your food is ready. Please collect it at the restaurant counter.</p>}

    {current.status === "AWAITING_CONFIRMATION" && <p>Your order has been saved. Please wait for restaurant confirmation before collecting.</p>}
    {error && <p role="alert" className="cart-warning">{error} Showing last known status.</p>}
    {!finished && <p className="cart-note">Keep this page open to see order updates.</p>}
  </div>;
}
