import { useCallback, useRef, useState } from "react";

async function post(url, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body), cache: "no-store", signal: controller.signal});
    return {response, payload: await response.json().catch(() => null)};
  } finally { clearTimeout(timeout); }
}

export function validReceipt(data, slug) {
  return data?.restaurant_slug === slug && typeof data.order_code === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(data.tracking_token || "") &&
    /^\d+\.\d{2}$/.test(data.total || "");
}

export async function lookupOrder(slug, credential) {
  const {response, payload} = await post(`/api/restaurants/${slug}/orders/status/`, credential);
  if (response.status === 404) return null;
  if (!response.ok || !validReceipt(payload?.data, slug)) throw new Error("Unable to verify order status. Retry shortly.");
  return payload.data;
}

function read(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || "null"); } catch { return null; }
}

const TRACKING_KEY = "ramyas_session_orders_v2";
const RESTAURANTS = ["amirtham", "meridian"];
const TERMINAL = new Set(["COLLECTED", "REJECTED", "CANCELLED", "NO_SHOW"]);
export const isFinishedOrder = order => TERMINAL.has(order.status);

// Keep only non-contact fields already returned by the credential-protected API.
function trackingSummary(data) {
  if (!RESTAURANTS.includes(data?.restaurant_slug) || !validReceipt(data, data.restaurant_slug)) return null;
  const {restaurant_slug, order_code, tracking_token, status, payment_status, total, ready_by, prep_minutes, created_at} = data;
  return {restaurant_slug, order_code, tracking_token, status, payment_status, total, ready_by, prep_minutes, created_at};
}
export function mergeTrackingOrders(previous, incoming) {
  const byToken = new Map();
  for (const candidate of [...previous, ...incoming]) {
    const order = trackingSummary(candidate);
    if (!order) continue;
    const old = byToken.get(order.tracking_token);
    if (old && (old.restaurant_slug !== order.restaurant_slug || old.order_code !== order.order_code)) continue;
    byToken.set(order.tracking_token, {...order, created_at: order.created_at || old?.created_at});
  }
  // Unknown legacy timestamps are not invented. Stable order for ties.
  return [...byToken.values()].sort((a,b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
}
export function readTrackingOrders() {
  const stored = read(TRACKING_KEY);
  const legacy = RESTAURANTS.map(slug => read(`${slug}_last_order_v1`)).filter(Boolean);
  return mergeTrackingOrders(legacy, Array.isArray(stored) ? stored : []);
}
function saveTrackingOrders(orders) {
  try {
    sessionStorage.setItem(TRACKING_KEY, JSON.stringify(orders));
    // Remove legacy only after the new list was persisted successfully.
    RESTAURANTS.forEach(slug => sessionStorage.removeItem(`${slug}_last_order_v1`));
    return true;
  } catch { return false; }
}

export default function useOrderSubmission(slug, cart, refreshPricing, refreshMenu) {
  const pendingKey = `${slug}_pending_order_v1`;
  const [pending, setPending] = useState(() => {
    const value = read(pendingKey);
    return value && /^[0-9a-f-]{36}$/i.test(value.key || "") && /^[0-9a-f]{64}$/.test(value.digest || "") ? value : null;
  });
  const [receipts, setReceipts] = useState(readTrackingOrders);
  const receiptsRef = useRef(receipts);
  const [trackingStorageFailed, setTrackingStorageFailed] = useState(false);
  const updateTracking = useCallback((data) => {
    const next = mergeTrackingOrders(receiptsRef.current, [data]);
    receiptsRef.current = next;
    setReceipts(next);
    setTrackingStorageFailed(!saveTrackingOrders(next));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const retryRef = useRef(null);

  function finish(data) {
    // Store only a random tracking credential and non-contact order summary.
    try {
      sessionStorage.removeItem(pendingKey);
    } catch { /* Receipt remains accessible in memory. */ }
    updateTracking(data);
    setPending(null);
    retryRef.current = null;
    cart.clearCart();
    setError("");
    return data;
  }

  async function submit(customer, pricing) {
    if (busyRef.current) return null;
    busyRef.current = true; setBusy(true); setError("");
    let entry = pending;
    try {
      if (!pricing || pricing.restaurant_slug !== slug) throw new Error("Verify your bill first.");
      const body = {...customer, expected_total: pricing.total, items: cart.items.map(({id, quantity}) => ({menu_item_id: String(id), quantity})).sort((a,b) => a.menu_item_id.localeCompare(b.menu_item_id))};
      const key = entry?.key || crypto.randomUUID();
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key + JSON.stringify(body))))).map(b => b.toString(16).padStart(2,"0")).join("");
      if (entry && entry.digest !== digest) throw new Error("A previous request is unresolved. Check its status or retry with the original details and bill. Do not place a second order.");
      entry = {key, digest};
      sessionStorage.setItem(pendingKey, JSON.stringify(entry));
      setPending(entry);
      retryRef.current = {...body, idempotency_key: key};
      return await send(retryRef.current);
    } catch (err) { setError(err.message || "Unable to submit order."); return null; }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function send(body) {
    try {
      const {response, payload} = await post(`/api/restaurants/${slug}/orders/`, body);
      if (response.ok && payload?.success === true && validReceipt(payload.data, slug)) return finish(payload.data);
      if (["PRICE_CHANGED", "INVALID_ORDER", "INVALID_INPUT", "RESTAURANT_UNAVAILABLE"].includes(payload?.code) && [400,409].includes(response.status)) {
        // An older request might have succeeded. Check its credential before permitting a new key.
        const existing = await lookupOrder(slug, {idempotency_key:body.idempotency_key});
        if (existing) return finish(existing);
        sessionStorage.removeItem(pendingKey); setPending(null); retryRef.current = null;
        refreshPricing(); refreshMenu();
        setError(payload.message || "Review your order and try again.");
      } else {
        setError("Order outcome is not confirmed. Check status or retry the same request; do not place a duplicate order.");
      }
    } catch { setError("Connection interrupted. Check status or retry the same request; do not place a duplicate order."); }
    return null;
  }

  async function retry() {
    if (busyRef.current || !retryRef.current) return null;
    busyRef.current = true; setBusy(true); setError("");
    try { return await send(retryRef.current); }
    finally { busyRef.current = false; setBusy(false); }
  }

  async function recover() {
    if (busyRef.current || !pending?.key) return null;
    busyRef.current = true; setBusy(true); setError("");
    try {
      const data = await lookupOrder(slug, {idempotency_key: pending.key});
      if (data) return finish(data);
      setError("Order not found yet. Retry the same request or contact the restaurant if it remains unresolved.");
    } catch (err) { setError(err.message); }
    finally { busyRef.current = false; setBusy(false); }
    return null;
  }
  return {pending, receipts, updateTracking, trackingStorageFailed, busy, error, submit, retry, recover, canRetry: Boolean(retryRef.current)};
}
