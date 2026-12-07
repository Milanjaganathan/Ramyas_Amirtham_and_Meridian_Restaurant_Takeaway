import { useEffect, useState } from "react";
import { lookupOrder } from "../hooks/useOrderSubmission";

const labels = {PLACED:"Order received", AWAITING_CONFIRMATION:"Awaiting restaurant confirmation", ACCEPTED:"Order confirmed", PREPARING:"Preparing your food", READY:"Ready for collection", COLLECTED:"Collected", REJECTED:"Order rejected", CANCELLED:"Order cancelled", UNCONFIRMED:"Not confirmed", NO_SHOW:"Not collected"};
const terminal = new Set(["COLLECTED", "REJECTED", "CANCELLED", "NO_SHOW"]);
function CustomerOrderProgress({ status }) {
  const stages = [
    "Order Received & Confirmation",
    "Food Preparation",
    "Ready & Collection",
  ];

  const current = {
    PLACED: 0,
    AWAITING_CONFIRMATION: 0,
    ACCEPTED: 1,
    PREPARING: 1,
    READY: 2,
    COLLECTED: 3,
  }[status];

  if (current === undefined) return null;

  return (
    <ol
      aria-label="Order tracking progress"
      style={{
        listStyle: "none",
        padding: 0,
        margin: "16px 0",
        display: "grid",
        gap: 10
      }}
    >
      {stages.map((label, index) => {
        const completed = current > index;
        const active = current === index;

        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: 12,
              border: "1px solid #dce4d7",
              borderRadius: 10,
              background: completed
                ? "#edf4df"
                : active ? "#f0f8fb" : "#ffffff"
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: "grid",
                placeItems: "center",
                width: 30,
                height: 30,
                flexShrink: 0,
                borderRadius: "50%",
                background: completed
                  ? "#a6ce39"
                  : active ? "#00749b" : "#e5e7eb",
                color: active ? "#fff" : "#252525",
                fontWeight: 700
              }}
            >
              {completed ? "?" : index + 1}
            </span>

            <div>
              <strong>{label}</strong>
              <div style={{fontSize: 12}}>
                {completed
                  ? "Completed"
                  : active
                    ? "In progress"
                    : "Pending"}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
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
    {current.ready_by && <p>Estimated collection: {new Date(current.ready_by).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"})} IST</p>}
    {current.status === "AWAITING_CONFIRMATION" && <p>Your order has been saved. Please wait for restaurant confirmation before collecting.</p>}
    {error && <p role="alert" className="cart-warning">{error} Showing last known status.</p>}
    {!finished && <p className="cart-note">Keep this page open to see order updates.</p>}
  </div>;
}
