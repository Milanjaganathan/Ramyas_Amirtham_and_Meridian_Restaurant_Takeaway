import { useCallback, useEffect, useRef, useState } from "react";
import { authenticatedFetch } from "./auth";
import orderAlertUrl from "../assets/new-order-alert.mp3";

const labels = {AWAITING_CONFIRMATION:"Order Received", ACCEPTED:"Order Accepted", PREPARING:"Preparing Food", READY:"Ready for Pickup", COLLECTED:"Order Collected"};
const dateTime = value => value ? new Date(value).toLocaleString("en-IN", {timeZone:"Asia/Kolkata"}) + " IST" : "";

function OrderFollowUp({ order }) {
  const stages = [
    "Order Received",
    "Order Accepted",
    "Ready for Pickup",
  ];

  const current = {
    AWAITING_CONFIRMATION: 0,
    ACCEPTED: 1,
    PREPARING: 1,
    READY: 2,
    COLLECTED: 3,
  }[order.status];

  if (current === undefined) return null;

  const canCall =
    current < 3 &&
    /^\+91[6-9][0-9]{9}$/.test(order.customer_mobile || "");

  const overdue =
    current === 1 &&
    order.ready_by &&
    Date.parse(order.ready_by) < Date.now();

  return (
    <section className="admin-followup" aria-label="Order follow-up">
      <strong>Order Follow-up</strong>

      <ol className="admin-followup-steps">
        {stages.map((label, index) => (
          <li
            key={label}
            aria-current={current === index ? "step" : undefined}
            data-stage={current > index ? "done" : current === index ? "active" : "pending"}
          >
            <span className="admin-step-number" aria-hidden="true">{current > index ? "✓" : index + 1}</span>
            <span className="admin-step-copy"><strong>{label}</strong><small>{current > index ? "Completed" : current === index ? "In progress" : "Pending"}</small></span>
          </li>
        ))}
      </ol>

      {overdue && (
        <p role="status" style={{color: "#b91c1c"}}>
          Estimated preparation time exceeded.
          Please follow up.
        </p>
      )}

      {canCall && (
        <p>
          <a className="admin-call-customer" href={"tel:" + order.customer_mobile}>
            Call Customer
          </a>
        </p>
      )}
    </section>
  );
}

function OrderCard({ order, busy, act }) {
  const [minutes, setMinutes] = useState("");
  const [payment, setPayment] = useState("");
  return <article className="admin-order-card" data-status={order.status}>
    <div className="admin-order-title"><strong>{order.order_code}</strong><span>{labels[order.status] || order.status}</span></div>
    <p>{dateTime(order.created_at)}</p>
    <p><strong>{order.customer_name}</strong> · {order.customer_mobile}</p>
    {order.customer_address && <p>Address: {order.customer_address}</p>}
    {order.notes && <p>Notes: {order.notes}</p>}
    <p>Requested collection: {order.requested_collection_time ? dateTime(order.requested_collection_time) : "ASAP"}</p>
    {order.ready_by && <p><strong>Approximate pickup:</strong> {dateTime(order.ready_by)}{order.prep_minutes ? ` · ${order.prep_minutes} min preparation` : ""}</p>}
    <div className="admin-order-items">{order.items.map((item,i) => <div key={i}><span>{item.quantity} × {item.name}</span><span>₹{item.line_total}</span></div>)}</div>
    <p>Subtotal ₹{order.subtotal} · Discount ₹{order.discount_amount} · GST ₹{order.gst_amount}</p>
    <p><strong>Payable ₹{order.total}</strong> · {order.payment_status === "RECEIVED" ? `Paid (${order.payment_mode})` : "Pay at counter"}</p>
    <OrderFollowUp order={order} />
    <div className="admin-order-actions">
      {order.status !== "COLLECTED" && <p className="admin-next-action"><strong>Next action</strong><span>{order.status === "AWAITING_CONFIRMATION" ? (order.acknowledged ? "Enter the approximate preparation time, then accept the order." : "Review the items and acknowledge the new order.") : order.status === "ACCEPTED" ? "Start preparing when the kitchen begins work." : order.status === "PREPARING" ? "Mark ready only when the food is packed." : order.status === "READY" ? "Collect payment, then record the actual pickup." : "Review the current order status."}</span></p>}
      {order.status === "AWAITING_CONFIRMATION" && !order.acknowledged && <button disabled={busy} onClick={() => act(order.id, {action:"ACKNOWLEDGE"})}>Review &amp; Acknowledge</button>}
      {order.status === "AWAITING_CONFIRMATION" && order.acknowledged && <form onSubmit={event => {event.preventDefault(); act(order.id, {action:"ACCEPT", prep_minutes:Number(minutes)});}}>
        <label>Approximate preparation time (minutes)<input required type="number" min="1" max="1440" step="1" value={minutes} onChange={event => setMinutes(event.target.value)} disabled={busy}/></label>
        <button disabled={busy || !minutes}>Accept Order</button>
      </form>}
      {order.status === "ACCEPTED" && <button disabled={busy} onClick={() => act(order.id, {action:"PREPARING"})}>Start Preparing Food</button>}
      {order.status === "PREPARING" && <button disabled={busy} onClick={() => act(order.id, {action:"READY"})}>Mark Ready for Pickup</button>}
      {order.status === "READY" && <form onSubmit={event => {event.preventDefault(); if (window.confirm("Confirm that payment has actually been received and the order collected?")) act(order.id, {action:"COLLECT", payment_mode:payment});}}>
        <label>Counter payment <select required value={payment} onChange={event => setPayment(event.target.value)} disabled={busy}><option value="">Select payment method</option><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option></select></label>
        <button disabled={busy || !payment}>Record payment &amp; pickup</button>
      </form>}
    </div>
  </article>;
}

export default function OrderManagement({ restaurantSlug, restaurants, active, onOpen, onSwitch }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audio = useRef(null);
  const alertBuffer = useRef(null);
  const alertPlayback = useRef(null);
  const currentRequest = useRef(null);
  const actionBusy = useRef(false);
  const context = useRef({restaurantSlug, active});
  context.current = {restaurantSlug, active};
  const mounted = useRef(false);
  const endpoint = `/api/cms/restaurants/${restaurantSlug}/orders/`;

  const load = useCallback(async () => {
    if (!mounted.current || currentRequest.current || actionBusy.current) return;
    const controller = new AbortController();
    currentRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await authenticatedFetch(endpoint + (active ? "" : "?summary=1"), {cache:"no-store", signal:controller.signal});
      const data = await response.json().catch(() => null);
      if (!mounted.current || currentRequest.current !== controller || controller.signal.aborted || context.current.restaurantSlug !== restaurantSlug || context.current.active !== active) return;
      if (!response.ok || data?.restaurant_slug !== restaurantSlug || !Array.isArray(data.orders) || !data.unacknowledged) {
        if ([401,403].includes(response.status)) setResult(null);
        throw new Error("Unable to access restaurant orders. Verify connection and permissions.");
      }
      setResult({...data, active}); setError("");
    } catch (err) {
      if (mounted.current && currentRequest.current === controller && context.current.restaurantSlug === restaurantSlug && context.current.active === active) setError(err.name === "AbortError" ? "Order refresh interrupted. Last known data may be outdated." : err.message);
    } finally { clearTimeout(timeout); if (currentRequest.current === controller) currentRequest.current = null; }
  }, [endpoint, restaurantSlug, active]);

  useEffect(() => {
    mounted.current = true;
    setError("");
    load();
    const timer = setInterval(load, 10000);
    window.addEventListener("online", load);
    document.addEventListener("visibilitychange", load);
    return () => { mounted.current = false; clearInterval(timer); window.removeEventListener("online", load); document.removeEventListener("visibilitychange", load); currentRequest.current?.abort(); currentRequest.current = null; };
  }, [load]);


  const counts = result?.unacknowledged || {};
  const alerts = restaurants.filter(r => Number(counts[r.slug]) > 0);
  const hasAlert = alerts.length > 0;

  function beep() {
    const ctx = audio.current;
    if (!ctx || ctx.state !== "running") return;
    if (alertPlayback.current) return;
    if (alertBuffer.current?.ctx === ctx) {
      const source = ctx.createBufferSource();
      source.buffer = alertBuffer.current.buffer;
      source.connect(ctx.destination);
      alertPlayback.current = source;
      source.onended = () => {
        if (alertPlayback.current === source) alertPlayback.current = null;
        source.disconnect();
      };
      try { source.start(); return; }
      catch { alertPlayback.current = null; source.disconnect(); }
    }
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = 740;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(); oscillator.stop(ctx.currentTime + 0.35);
  }

  useEffect(() => {
    let disposed = false;
    const download = new AbortController();
    const sync = () => { if (!disposed) setSoundEnabled(audio.current?.state === "running"); };
    function initialise() {
      if (disposed) return;
      try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!audio.current || audio.current.state === "closed") {
          audio.current = new Audio();
          audio.current.addEventListener("statechange", sync);
          const ctx = audio.current;
          alertBuffer.current = null;
          fetch(orderAlertUrl, {signal: download.signal})
            .then(response => {
              if (!response.ok) throw new Error("Order alert audio unavailable");
              return response.arrayBuffer();
            })
            .then(bytes => ctx.decodeAudioData(bytes))
            .then(buffer => {
              if (!disposed && audio.current === ctx) alertBuffer.current = {ctx, buffer};
            })
            .catch(() => { /* Keep the existing oscillator fallback. */ });
        }
        if (audio.current.state !== "running") audio.current.resume().then(sync).catch(sync);
        else sync();
      } catch { sync(); }
    }
    const onReturn = () => { if (document.visibilityState === "visible") initialise(); };
    document.addEventListener("pointerup", initialise, true);
    document.addEventListener("keydown", initialise, true);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", initialise);
    initialise();
    return () => {
      disposed = true;
      download.abort();
      alertBuffer.current = null;
      const source = alertPlayback.current;
      alertPlayback.current = null;
      if (source) { try { source.stop(); } catch { /* Already stopped. */ } }
      document.removeEventListener("pointerup", initialise, true);
      document.removeEventListener("keydown", initialise, true);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", initialise);
      const ctx = audio.current;
      audio.current = null;
      if (ctx) { ctx.removeEventListener("statechange", sync); ctx.close().catch(() => {}); }
    };
  }, []);

  useEffect(() => {
    if (!soundEnabled || !hasAlert) return;
    beep();
    const timer = setInterval(beep, 2000);
    return () => {
      clearInterval(timer);
      const source = alertPlayback.current;
      alertPlayback.current = null;
      if (source) { try { source.stop(); } catch { /* Already stopped. */ } }
    };
  }, [soundEnabled, hasAlert]);

  async function act(id, body) {
    if (actionBusy.current || error) return;
    actionBusy.current = true; setBusy(true);
    currentRequest.current?.abort(); currentRequest.current = null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await authenticatedFetch(`${endpoint}${id}/action/`, {method:"POST", body:JSON.stringify(body), signal:controller.signal});
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.restaurant_slug !== restaurantSlug || !data.order) throw new Error(data?.message || "Order update not verified. Refresh before retrying.");
      if (mounted.current && context.current.restaurantSlug === restaurantSlug) setResult(prev => prev?.restaurant_slug === restaurantSlug ? {...prev, orders:prev.orders.map(o => o.id === id ? data.order : o)} : prev);
    } catch (err) { if (mounted.current && context.current.restaurantSlug === restaurantSlug) setError(err.message || "Order update not verified."); }
    finally { clearTimeout(timeout); actionBusy.current = false; if (mounted.current) {setBusy(false); if (context.current.restaurantSlug === restaurantSlug && context.current.active === active) load();} }
  }

  const orders = result?.restaurant_slug === restaurantSlug && result.active ? result.orders : [];
  return <section className="admin-orders">
    <div className="admin-order-alert" data-pending={hasAlert ? "yes" : "no"} role="status">
      {hasAlert && !soundEnabled && <span className="admin-sound-status" data-running="no" role="alert">Order sound unavailable. Check browser audio.</span>}
      {alerts.map(r => <button key={r.slug} type="button" onClick={() => {onSwitch(r.slug); onOpen();}}>{r.name}: {counts[r.slug]} order(s) awaiting acceptance</button>)}
      {!hasAlert && result && <span>No orders awaiting acceptance</span>}
      {!active && <button type="button" onClick={onOpen}>View orders</button>}
      {error && <span role="alert">{error} <button type="button" onClick={load}>Refresh</button></span>}
    </div>
    {active && <><h2>Takeaway Orders</h2><p>Review each order and follow the next action. Orders refresh automatically every 10 seconds.</p>
      {!result || result.restaurant_slug !== restaurantSlug || !result.active ? <p>Loading orders…</p> : !orders.length ? <p>No active or recent orders.</p> : <div className="admin-order-grid">{orders.map(order => <OrderCard key={`${restaurantSlug}:${order.id}`} order={order} busy={busy || Boolean(error)} act={act}/>)}</div>}
      {orders.length === 100 && <p>Showing the first 100 prioritised orders. Orders awaiting acceptance appear first.</p>}
    </>}
  </section>;
}
