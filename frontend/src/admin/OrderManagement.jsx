import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  PackageCheck,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { authenticatedFetch } from "./auth";
import orderAlertUrl from "../assets/new-order-alert.mp3";

const WORKFLOW_TABS = [
  { id: "accept", label: "Order Accept", icon: CheckCircle2 },
  { id: "preparing", label: "Preparing", icon: ChefHat },
  { id: "ready", label: "Order Ready", icon: PackageCheck },
  { id: "receipt", label: "Receipt", icon: Receipt },
  { id: "delivery", label: "Delivery", icon: Truck },
];

const STAGE_FOR_STATUS = {
  PLACED: "accept",
  AWAITING_CONFIRMATION: "accept",
  ACCEPTED: "preparing",
  PREPARING: "preparing",
  READY: "ready",
  RECEIPT: "receipt",
  DELIVERY: "delivery",
  COLLECTED: "delivered",
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const money = (value) => currencyFormatter.format(Number(value || 0));

const formatTimeShort = (value) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "";

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }) + " IST"
    : "";

function formatCountdown(readyByIso, nowMs) {
  if (!readyByIso) return "";
  const target = Date.parse(readyByIso);
  if (!Number.isFinite(target)) return "";
  const diffSec = Math.round((target - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const mmss = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return diffSec >= 0 ? mmss : `-${mmss}`;
}

function PrintableReceipt({ order, mode }) {
  if (!order) return null;
  const isKot = mode === "KOT";
  return (
    <div className="admin-print-sheet" aria-hidden="true">
      <div className="admin-print-receipt">
        <div className="admin-print-header">
          <h2>{order.restaurant_name || "Ramyas Hotels"}</h2>
          <p>{isKot ? "KITCHEN ORDER TICKET (KOT)" : "Ramyas Hotels · Takeaway Receipt"}</p>
          <strong>Order #{order.order_code}</strong>
          <span>{formatDateTime(order.receipt_at || order.created_at)}</span>
        </div>
        <div className="admin-print-customer">
          <div>
            <strong>Customer:</strong> {order.customer_name}
          </div>
          <div>
            <strong>Mobile:</strong> {order.customer_mobile}
          </div>
          {order.customer_address && (
            <div>
              <strong>Address:</strong> {order.customer_address}
            </div>
          )}
          {order.notes && (
            <div>
              <strong>Notes:</strong> {order.notes}
            </div>
          )}
        </div>
        <table className="admin-print-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              {!isKot && <th>Rate</th>}
              {!isKot && <th>Amount</th>}
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id || `${item.name}-${item.quantity}`}>
                <td>{item.name}</td>
                <td>{item.quantity}</td>
                {!isKot && <td>{money(item.unit_price)}</td>}
                {!isKot && <td>{money(item.line_total)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {!isKot && (
          <div className="admin-print-totals">
            <div>
              <span>Subtotal</span>
              <span>{money(order.subtotal)}</span>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div>
                <span>Discount</span>
                <span>- {money(order.discount_amount)}</span>
              </div>
            )}
            <div>
              <span>GST ({Number(order.gst_percent || 0)}%)</span>
              <span>{money(order.gst_amount)}</span>
            </div>
            <div className="admin-print-grand">
              <strong>Total</strong>
              <strong>{money(order.total)}</strong>
            </div>
          </div>
        )}
        <p className="admin-print-footer">
          {isKot ? "Kitchen Copy" : `Thank you for ordering from ${order.restaurant_name}!`}
        </p>
      </div>
    </div>
  );
}

function IncomingOrderModal({
  incomingOrders,
  acceptedBanner,
  muted,
  onToggleMute,
  onClose,
  onAccept,
  onReject,
  onDeleteItem,
  onPrint,
  busy,
}) {
  const order = incomingOrders[0] || null;
  const [prepMinutes, setPrepMinutes] = useState(15);

  if (!order && !acceptedBanner) return null;

  const nonFreeCount = order ? order.items.filter((i) => !i.is_free).length : 0;

  return (
    <div className="zomato-modal-backdrop" role="dialog" aria-modal="true" aria-label="New incoming order">
      <div className="zomato-modal-card">
        <div className="zomato-modal-header">
          <strong>
            {acceptedBanner
              ? "Order update"
              : `${incomingOrders.length} new ${incomingOrders.length === 1 ? "order" : "orders"}`}
          </strong>
          <div className="zomato-modal-header-actions">
            <button
              type="button"
              className={`zomato-mute-btn${muted ? " is-muted" : ""}`}
              onClick={onToggleMute}
            >
              {muted ? "Unmute" : "Mute"}{" "}
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <button
              type="button"
              className="zomato-close-btn"
              onClick={onClose}
              aria-label="Minimize new order popup"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="zomato-modal-brand-strip" data-restaurant={order?.restaurant_slug || "amirtham"}>
          <span>
            {(order?.restaurant_name || acceptedBanner?.restaurantName || "Ramyas").toUpperCase()} · RAMYAS HOTELS
          </span>
        </div>

        {acceptedBanner ? (
          <div className="zomato-accepted-state">
            <div className="zomato-accepted-circle">
              <Check size={34} strokeWidth={3} />
            </div>
            <h3>Order accepted</h3>
            <p>{acceptedBanner.orderCode} moved to Preparing</p>
          </div>
        ) : (
          <>
            <div className="zomato-modal-body">
              <div className="zomato-modal-order-meta">
                <div>
                  <strong>ID: {order.order_code}</strong>
                  <span> | {formatTimeShort(order.created_at)}</span>
                  <p>
                    {order.restaurant_name} · {order.customer_mobile}
                  </p>
                </div>
                <div className="zomato-modal-customer-right">
                  <strong>{order.customer_name}</strong>
                  {order.customer_address && <small>{order.customer_address}</small>}
                </div>
              </div>

              {order.notes && (
                <div className="zomato-note-chip">Note: {order.notes}</div>
              )}

              <div className="zomato-modal-items">
                {order.items.map((item) => {
                  const isOnlyRemaining = nonFreeCount <= 1 && !item.is_free;
                  return (
                    <div className="zomato-modal-item-row" key={item.id}>
                      <div className="zomato-item-left">
                        <span className="zomato-item-title">
                          {item.quantity} × {item.name}
                        </span>
                      </div>
                      <div className="zomato-item-right">
                        <span>{money(item.line_total)}</span>
                        {order.can_edit_items && !item.is_free && (
                          <button
                            type="button"
                            className="admin-item-delete-btn"
                            title={
                              isOnlyRemaining
                                ? "Cannot delete last remaining item"
                                : `Delete ${item.name}`
                            }
                            disabled={busy || isOnlyRemaining}
                            onClick={() => onDeleteItem(order, item)}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="zomato-modal-bill">
                <div>
                  <span>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span>
                  <span>{money(order.subtotal)}</span>
                </div>
                <div>
                  <span>Taxes (GST {Number(order.gst_percent || 0)}%)</span>
                  <span>{money(order.gst_amount)}</span>
                </div>
                {Number(order.discount_amount) > 0 && (
                  <div className="zomato-bill-discount">
                    <span>Discount</span>
                    <span>- {money(order.discount_amount)}</span>
                  </div>
                )}
                <div className="zomato-bill-total">
                  <strong>Total Bill</strong>
                  <strong>{money(order.total)}</strong>
                </div>
              </div>

              <div className="zomato-prep-section">
                <div className="zomato-prep-top">
                  <span>Set food preparation time</span>
                  <div className="zomato-print-pills">
                    <button
                      type="button"
                      onClick={() => onPrint(order, "KOT")}
                    >
                      <Printer size={13} /> KOT
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrint(order, "ORDER")}
                    >
                      <Printer size={13} /> ORDER
                    </button>
                  </div>
                </div>
                <div className="zomato-prep-stepper">
                  <button
                    type="button"
                    disabled={busy || prepMinutes <= 1}
                    onClick={() => setPrepMinutes((m) => Math.max(1, m - 1))}
                    aria-label="Decrease preparation minutes"
                  >
                    −
                  </button>
                  <strong>{prepMinutes} mins</strong>
                  <button
                    type="button"
                    disabled={busy || prepMinutes >= 240}
                    onClick={() => setPrepMinutes((m) => Math.min(240, m + 1))}
                    aria-label="Increase preparation minutes"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="zomato-modal-footer">
              <button
                type="button"
                className="zomato-reject-btn"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      `Reject order ${order.order_code} from ${order.customer_name}?`
                    )
                  ) {
                    onReject(order);
                  }
                }}
              >
                Reject
              </button>
              <button
                type="button"
                className="zomato-accept-btn"
                disabled={busy}
                onClick={() => onAccept(order, prepMinutes)}
              >
                Accept order
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function HorizontalOrderCard({
  order,
  stage,
  busy,
  nowMs,
  highlighted,
  onAction,
  onDeleteItem,
  onPrint,
}) {
  const [prepMinutes, setPrepMinutes] = useState(
    Number(order.prep_minutes) || 15
  );
  const nonFreeCount = order.items.filter((i) => !i.is_free).length;
  const canCall = /^\+91[6-9][0-9]{9}$/.test(order.customer_mobile || "");
  const countdown =
    stage === "preparing" ? formatCountdown(order.ready_by, nowMs) : "";
  const isOverdue =
    stage === "preparing" &&
    order.ready_by &&
    Date.parse(order.ready_by) < nowMs;

  return (
    <article
      className={`zomato-order-row${highlighted ? " is-highlighted" : ""}`}
      data-restaurant={order.restaurant_slug}
    >
      {/* Left column: Restaurant, Order ID, KOT/ORDER print, Customer */}
      <div className="zomato-row-left">
        <div
          className={`zomato-brand-pill ${
            order.restaurant_slug === "meridian" ? "meridian" : "amirtham"
          }`}
        >
          {order.restaurant_name} · Ramyas Hotels
        </div>

        <div className="zomato-row-id-line">
          <strong>ID: {order.order_code}</strong>
        </div>

        <div className="zomato-print-pills">
          <button type="button" onClick={() => onPrint(order, "KOT")}>
            <Printer size={13} /> KOT
          </button>
          <button type="button" onClick={() => onPrint(order, "ORDER")}>
            <Printer size={13} /> ORDER
          </button>
        </div>

        <div className="zomato-customer-block">
          <div className="zomato-customer-top">
            <strong>{order.customer_name}</strong>
            {canCall && (
              <a href={`tel:${order.customer_mobile}`}>
                <Phone size={13} /> Call
              </a>
            )}
          </div>
          <span>{order.customer_mobile}</span>
          {order.customer_address && <small>{order.customer_address}</small>}
          {order.notes && <small className="zomato-note-inline">Note: {order.notes}</small>}
        </div>

        <div className="zomato-placed-time">
          Placed: {formatTimeShort(order.created_at)}
        </div>
      </div>

      {/* Middle column: Items, delete button, Total Bill, Primary Zomato-style CTA */}
      <div className="zomato-row-middle">
        <div className="zomato-row-items">
          {order.items.map((item) => {
            const isOnlyRemaining = nonFreeCount <= 1 && !item.is_free;
            return (
              <div className="zomato-row-item" key={item.id}>
                <span className="zomato-row-item-name">
                  {item.quantity} × {item.name}
                </span>
                <div className="zomato-row-item-right">
                  <span>{money(item.line_total)}</span>
                  {order.can_edit_items && !item.is_free && stage !== "delivery" && (
                    <button
                      type="button"
                      className="admin-item-delete-btn"
                      title={
                        isOnlyRemaining
                          ? "Cannot delete last remaining item"
                          : `Delete ${item.name}`
                      }
                      aria-label={`Delete ${item.name} from ${order.order_code}`}
                      disabled={busy || isOnlyRemaining}
                      onClick={() => onDeleteItem(order, item)}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="zomato-row-bill-line">
          <span>
            Total Bill (GST {money(order.gst_amount)}
            {Number(order.discount_amount) > 0
              ? ` · Saved ${money(order.discount_amount)}`
              : ""}
            )
          </span>
          <strong>{money(order.total)}</strong>
        </div>

        <div className="zomato-row-cta-wrap">
          {stage === "accept" && (
            <div className="zomato-inline-accept">
              <div className="zomato-prep-stepper compact">
                <button
                  type="button"
                  disabled={busy || prepMinutes <= 1}
                  onClick={() => setPrepMinutes((m) => Math.max(1, m - 1))}
                >
                  −
                </button>
                <span>{prepMinutes} mins</span>
                <button
                  type="button"
                  disabled={busy || prepMinutes >= 240}
                  onClick={() => setPrepMinutes((m) => Math.min(240, m + 1))}
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="zomato-cta-btn accept"
                disabled={busy}
                onClick={() =>
                  onAction(
                    order,
                    { action: "ACCEPT", prep_minutes: prepMinutes },
                    "preparing"
                  )
                }
              >
                Accept order → Preparing
              </button>
            </div>
          )}

          {stage === "preparing" && (
            <button
              type="button"
              className={`zomato-cta-btn ready${isOverdue ? " overdue" : ""}`}
              disabled={busy}
              onClick={() => onAction(order, { action: "READY" }, "ready")}
            >
              Order ready {countdown ? `(${countdown})` : ""}
            </button>
          )}

          {stage === "ready" && (
            <button
              type="button"
              className="zomato-cta-btn receipt"
              disabled={busy}
              onClick={() => onAction(order, { action: "RECEIPT" }, "receipt")}
            >
              Generate Receipt → Receipt
            </button>
          )}

          {stage === "receipt" && (
            <div className="zomato-receipt-panel">
              <div className="zomato-receipt-summary-bar">
                <span>Receipt #{order.order_code} · {order.restaurant_name}</span>
                <strong>{money(order.total)}</strong>
              </div>
              <div className="zomato-receipt-actions">
                <button
                  type="button"
                  className="zomato-cta-btn receipt"
                  disabled={busy}
                  onClick={() =>
                    onPrint(order, "ORDER", () =>
                      onAction(order, { action: "DELIVERY" }, "delivery")
                    )
                  }
                >
                  <Printer size={15} /> Print Receipt → Delivery
                </button>
                <button
                  type="button"
                  className="zomato-secondary-btn"
                  disabled={busy}
                  onClick={() =>
                    onAction(order, { action: "DELIVERY" }, "delivery")
                  }
                >
                  Skip Print → Delivery
                </button>
              </div>
            </div>
          )}

          {stage === "delivery" && order.status === "DELIVERY" && (
            <button
              type="button"
              className="zomato-cta-btn accept"
              disabled={busy}
              onClick={() => onAction(order, { action: "DELIVER" }, null)}
            >
              Complete Delivery
            </button>
          )}

          {order.status === "COLLECTED" && (
            <div className="zomato-delivered-badge">
              <CheckCircle2 size={16} />
              <span>Delivered at {formatTimeShort(order.collected_at)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right column: Status & secondary actions */}
      <div className="zomato-row-right">
        <div className="zomato-timeline-info">
          <strong>
            {order.status === "COLLECTED"
              ? "Completed"
              : WORKFLOW_TABS.find((t) => t.id === stage)?.label}
          </strong>
          {order.ready_by && stage === "preparing" && (
            <small>Ready by {formatTimeShort(order.ready_by)}</small>
          )}
          {order.requested_collection_time && (
            <small>
              Requested: {formatTimeShort(order.requested_collection_time)}
            </small>
          )}
        </div>

        <div className="zomato-row-secondary-actions">
          {stage === "accept" && (
            <button
              type="button"
              className="zomato-reject-outline"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    `Reject order ${order.order_code} from ${order.customer_name}?`
                  )
                ) {
                  onAction(order, { action: "CANCEL" }, null);
                }
              }}
            >
              Reject Order
            </button>
          )}
          <button
            type="button"
            className="zomato-print-link"
            onClick={() => onPrint(order, "ORDER")}
          >
            <Printer size={13} /> Print Bill
          </button>
        </div>
      </div>
    </article>
  );
}

export default function OrderManagement({
  restaurants,
  isOrdersView,
  onOpenOrders,
}) {
  const [ordersData, setOrdersData] = useState(null);
  const [activeTab, setActiveTab] = useState("accept");
  const [pollError, setPollError] = useState("");
  const [actionError, setActionError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [restaurantFilter, setRestaurantFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightCode, setHighlightCode] = useState("");
  const [printState, setPrintState] = useState({ order: null, mode: "ORDER" });
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dismissedIncomingIds, setDismissedIncomingIds] = useState([]);
  const [acceptedBanner, setAcceptedBanner] = useState(null);

  const audio = useRef(null);
  const alertBuffer = useRef(null);
  const alertPlayback = useRef(null);
  const currentRequest = useRef(null);
  const actionBusy = useRef(false);
  const mounted = useRef(false);

  const load = useCallback(async (summaryOnly = false) => {
    if (!mounted.current || currentRequest.current || actionBusy.current) return;
    const controller = new AbortController();
    currentRequest.current = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = summaryOnly
        ? "/api/cms/orders/?summary=1"
        : "/api/cms/orders/";
      const response = await authenticatedFetch(url, {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (
        !mounted.current ||
        currentRequest.current !== controller ||
        controller.signal.aborted
      ) {
        return;
      }
      if (!response.ok || !data || !Array.isArray(data.orders) || !data.unacknowledged) {
        throw new Error(
          data?.message || data?.detail || "Unable to refresh orders."
        );
      }
      setOrdersData((prev) =>
        summaryOnly && prev
          ? {
              ...prev,
              unacknowledged: data.unacknowledged,
              stage_counts: data.stage_counts,
            }
          : data
      );
      setPollError("");
    } catch (err) {
      if (mounted.current && currentRequest.current === controller) {
        setPollError(
          err.name === "AbortError"
            ? "Order refresh interrupted. Retrying automatically."
            : err.message
        );
      }
    } finally {
      clearTimeout(timeout);
      if (currentRequest.current === controller) {
        currentRequest.current = null;
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const kickoff = setTimeout(() => load(!isOrdersView), 0);
    const pollTimer = setInterval(() => load(!isOrdersView), 8000);
    const clockTimer = setInterval(() => setNowMs(Date.now()), 1000);
    const onOnline = () => load(!isOrdersView);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        load(!isOrdersView);
      }
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      clearTimeout(kickoff);
      clearInterval(pollTimer);
      clearInterval(clockTimer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      currentRequest.current?.abort();
      currentRequest.current = null;
    };
  }, [load, isOrdersView]);

  const counts = ordersData?.unacknowledged || {};
  const alerts = restaurants.filter((r) => Number(counts[r.slug]) > 0);
  const hasAlert = alerts.length > 0;
  const totalIncomingAlerts = alerts.reduce(
    (sum, r) => sum + Number(counts[r.slug] || 0),
    0
  );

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
      try {
        source.start();
        return;
      } catch {
        alertPlayback.current = null;
        source.disconnect();
      }
    }
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = 740;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.35);
  }

  useEffect(() => {
    let disposed = false;
    const download = new AbortController();
    const sync = () => {
      if (!disposed) setSoundEnabled(audio.current?.state === "running");
    };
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
          fetch(orderAlertUrl, { signal: download.signal })
            .then((response) => {
              if (!response.ok) throw new Error("Order alert audio unavailable");
              return response.arrayBuffer();
            })
            .then((bytes) => ctx.decodeAudioData(bytes))
            .then((buffer) => {
              if (!disposed && audio.current === ctx) {
                alertBuffer.current = { ctx, buffer };
              }
            })
            .catch(() => {
              // Keep oscillator fallback.
            });
        }
        if (audio.current.state !== "running") {
          audio.current.resume().then(sync).catch(sync);
        } else {
          sync();
        }
      } catch {
        sync();
      }
    }
    const onReturn = () => {
      if (document.visibilityState === "visible") initialise();
    };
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
      if (source) {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
      }
      document.removeEventListener("pointerup", initialise, true);
      document.removeEventListener("keydown", initialise, true);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", initialise);
      const ctx = audio.current;
      audio.current = null;
      if (ctx) {
        ctx.removeEventListener("statechange", sync);
        ctx.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!soundEnabled || !hasAlert || muted) return;
    beep();
    const timer = setInterval(beep, 2000);
    return () => {
      clearInterval(timer);
      const source = alertPlayback.current;
      alertPlayback.current = null;
      if (source) {
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
      }
    };
  }, [soundEnabled, hasAlert, muted]);

  async function handleAction(order, body, nextTab, fromModal = false) {
    if (actionBusy.current) return;
    actionBusy.current = true;
    setBusy(true);
    setActionError("");
    setFeedback("");
    currentRequest.current?.abort();
    currentRequest.current = null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await authenticatedFetch(
        `/api/cms/orders/${order.id}/action/`,
        {
          method: "POST",
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.order) {
        throw new Error(
          data?.message ||
            data?.detail ||
            "Order update could not be completed. Refresh and try again."
        );
      }

      if (mounted.current) {
        setOrdersData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            unacknowledged: data.unacknowledged || prev.unacknowledged,
            stage_counts: data.stage_counts || prev.stage_counts,
            orders: prev.orders.map((existing) =>
              existing.id === order.id ? data.order : existing
            ),
          };
        });

        if (fromModal && body.action === "ACCEPT") {
          setAcceptedBanner({
            orderCode: data.order.order_code,
            restaurantName: data.order.restaurant_name,
          });
          window.setTimeout(() => {
            if (!mounted.current) return;
            setAcceptedBanner(null);
            setHighlightCode(data.order.order_code);
            setActiveTab("preparing");
            setFeedback(`${data.order.order_code} accepted and moved to Preparing.`);
          }, 1100);
        } else if (nextTab) {
          setHighlightCode(data.order.order_code);
          setActiveTab(nextTab);
          const tabLabel =
            WORKFLOW_TABS.find((t) => t.id === nextTab)?.label || nextTab;
          setFeedback(`${data.order.order_code} moved to ${tabLabel}.`);
        } else if (body.action === "DELIVER" || body.action === "COLLECT") {
          setFeedback(`${data.order.order_code} marked as delivered.`);
        } else if (body.action === "CANCEL") {
          setFeedback(`${data.order.order_code} was rejected.`);
        }
      }
    } catch (err) {
      if (mounted.current) {
        setActionError(err.message || "Unable to update order.");
      }
    } finally {
      clearTimeout(timeout);
      actionBusy.current = false;
      if (mounted.current) {
        setBusy(false);
        load(false);
      }
    }
  }

  async function handleDeleteOrderItem(order, item) {
    if (actionBusy.current) return;
    if (
      !window.confirm(
        `Delete "${item.name}" from order ${order.order_code}? The bill will be recalculated.`
      )
    ) {
      return;
    }

    actionBusy.current = true;
    setBusy(true);
    setActionError("");
    setFeedback("");
    try {
      const response = await authenticatedFetch(
        `/api/cms/orders/${order.id}/items/${item.id}/`,
        { method: "DELETE" }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.order) {
        throw new Error(
          data?.message || data?.detail || "Unable to delete food item."
        );
      }

      if (mounted.current) {
        setOrdersData((prev) =>
          prev
            ? {
                ...prev,
                orders: prev.orders.map((existing) =>
                  existing.id === order.id ? data.order : existing
                ),
              }
            : prev
        );
        setFeedback(`Removed "${item.name}" from ${order.order_code}.`);
      }
    } catch (err) {
      if (mounted.current) {
        setActionError(err.message || "Unable to delete food item.");
      }
    } finally {
      actionBusy.current = false;
      if (mounted.current) {
        setBusy(false);
        load(false);
      }
    }
  }

  function handlePrint(order, mode = "ORDER", onAfterPrint = null) {
    setPrintState({ order, mode });
    window.setTimeout(() => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener("afterprint", finish);
        setPrintState({ order: null, mode: "ORDER" });
        if (typeof onAfterPrint === "function") {
          onAfterPrint();
        }
      };
      window.addEventListener("afterprint", finish);
      window.print();
      window.setTimeout(finish, 300);
    }, 60);
  }

  const allOrders = useMemo(() => ordersData?.orders || [], [ordersData]);

  const incomingOrders = useMemo(
    () =>
      allOrders.filter(
        (order) =>
          STAGE_FOR_STATUS[order.status] === "accept" &&
          !dismissedIncomingIds.includes(order.id)
      ),
    [allOrders, dismissedIncomingIds]
  );

  const stageCounts = useMemo(() => {
    const filteredByRestaurant =
      restaurantFilter === "all"
        ? allOrders
        : allOrders.filter((o) => o.restaurant_slug === restaurantFilter);

    const computed = {
      accept: 0,
      preparing: 0,
      ready: 0,
      receipt: 0,
      delivery: 0,
      delivered: 0,
    };
    for (const order of filteredByRestaurant) {
      const stageKey = STAGE_FOR_STATUS[order.status];
      if (stageKey && stageKey in computed) {
        computed[stageKey] += 1;
      }
    }
    return computed;
  }, [allOrders, restaurantFilter]);

  const filteredTabOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allOrders.filter((order) => {
      if (STAGE_FOR_STATUS[order.status] !== activeTab) return false;
      if (
        restaurantFilter !== "all" &&
        order.restaurant_slug !== restaurantFilter
      ) {
        return false;
      }
      if (!q) return true;
      return [order.order_code, order.customer_name, order.customer_mobile]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [allOrders, activeTab, restaurantFilter, searchQuery]);

  const deliveredTodayOrders = useMemo(() => {
    if (activeTab !== "delivery") return [];
    const q = searchQuery.trim().toLowerCase();
    return allOrders.filter((order) => {
      if (order.status !== "COLLECTED") return false;
      if (
        restaurantFilter !== "all" &&
        order.restaurant_slug !== restaurantFilter
      ) {
        return false;
      }
      if (!q) return true;
      return [order.order_code, order.customer_name, order.customer_mobile]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [allOrders, activeTab, restaurantFilter, searchQuery]);

  const allAcceptOrders = useMemo(
    () =>
      allOrders.filter((order) => STAGE_FOR_STATUS[order.status] === "accept"),
    [allOrders]
  );

  return (
    <section className="admin-orders">
      <div
        className="admin-order-alert"
        data-pending={hasAlert ? "yes" : "no"}
        role="status"
      >
        <div className="admin-alert-left">
          {hasAlert ? (
            <>
              <button
                type="button"
                className="zomato-new-order-pill"
                onClick={() => {
                  setDismissedIncomingIds([]);
                  if (!isOrdersView) onOpenOrders();
                  setActiveTab("accept");
                }}
              >
                <Bell size={15} />
                {totalIncomingAlerts} new{" "}
                {totalIncomingAlerts === 1 ? "order" : "orders"} — Open Popup
              </button>
              {alerts.map((r) => (
                <span key={r.slug} className="zomato-alert-count-chip">
                  {r.name}: {counts[r.slug]}
                </span>
              ))}
            </>
          ) : (
            <span>
              {ordersData
                ? "Amirtham & Meridian orders synced — no pending alerts."
                : "Connecting to live order queue..."}
            </span>
          )}
          {hasAlert && !soundEnabled && !muted && (
            <span className="admin-sound-status" data-running="no" role="alert">
              Click anywhere to enable order alert sound.
            </span>
          )}
        </div>

        <div className="admin-alert-right">
          <button
            type="button"
            className="zomato-mute-btn"
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? "Unmute" : "Mute"}{" "}
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          {!isOrdersView && (
            <button type="button" onClick={onOpenOrders}>
              Open Orders
            </button>
          )}
          {pollError && (
            <span role="alert" className="admin-poll-warning">
              {pollError}{" "}
              <button type="button" onClick={() => load(false)}>
                Retry
              </button>
            </span>
          )}
        </div>
      </div>

      {isOrdersView && (
        <>
          <div className="zomato-top-controls">
            <div className="zomato-tabs" role="tablist" aria-label="Order workflow tabs">
              {WORKFLOW_TABS.map((tab) => {
                const TabIcon = tab.icon;
                const isActive = activeTab === tab.id;
                const count = stageCounts[tab.id] || 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`zomato-tab${isActive ? " active" : ""}`}
                    onClick={() => {
                      setHighlightCode("");
                      setActiveTab(tab.id);
                    }}
                  >
                    <TabIcon size={15} />
                    <span>
                      {tab.label} ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="zomato-filter-bar">
              <div
                className="admin-restaurant-filter-pills"
                role="group"
                aria-label="Filter by restaurant"
              >
                <button
                  type="button"
                  className={restaurantFilter === "all" ? "active" : ""}
                  onClick={() => setRestaurantFilter("all")}
                >
                  All Restaurants
                </button>
                {restaurants.map((r) => (
                  <button
                    key={r.slug}
                    type="button"
                    className={restaurantFilter === r.slug ? "active" : ""}
                    onClick={() => setRestaurantFilter(r.slug)}
                  >
                    {r.name}
                  </button>
                ))}
              </div>

              <div className="admin-orders-search">
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Search orders"
                  placeholder="Search order ID or customer..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </div>

              <button
                type="button"
                className="menu-refresh-button"
                disabled={busy}
                onClick={() => load(false)}
              >
                <RefreshCw size={15} /> Refresh
              </button>
            </div>
          </div>

          {actionError && (
            <div className="admin-alert admin-alert-error" role="alert">
              <AlertCircle size={17} />
              <span>{actionError}</span>
            </div>
          )}

          {feedback && (
            <div className="menu-alert menu-alert-success" role="status">
              {feedback}
            </div>
          )}

          {!ordersData ? (
            <p className="admin-empty-orders">
              Loading orders across Amirtham &amp; Meridian…
            </p>
          ) : filteredTabOrders.length === 0 ? (
            <div className="admin-empty-orders-card">
              <h3>
                No orders in{" "}
                {WORKFLOW_TABS.find((t) => t.id === activeTab)?.label}
              </h3>
              <p>
                {activeTab === "accept"
                  ? "New orders placed by Amirtham or Meridian guests will pop up automatically."
                  : "Orders moved to this stage will appear here."}
              </p>
            </div>
          ) : (
            <div className="zomato-order-list">
              {filteredTabOrders.map((order) => (
                <HorizontalOrderCard
                  key={order.id}
                  order={order}
                  stage={activeTab}
                  busy={busy}
                  nowMs={nowMs}
                  highlighted={highlightCode === order.order_code}
                  onAction={(ord, body, nextTab) =>
                    handleAction(ord, body, nextTab, false)
                  }
                  onDeleteItem={handleDeleteOrderItem}
                  onPrint={handlePrint}
                />
              ))}
            </div>
          )}

          {activeTab === "delivery" && deliveredTodayOrders.length > 0 && (
            <div className="admin-delivered-today-section">
              <h3>Delivered Today ({deliveredTodayOrders.length})</h3>
              <div className="zomato-order-list">
                {deliveredTodayOrders.map((order) => (
                  <HorizontalOrderCard
                    key={order.id}
                    order={order}
                    stage="delivery"
                    busy={busy}
                    nowMs={nowMs}
                    highlighted={false}
                    onAction={(ord, body, nextTab) =>
                      handleAction(ord, body, nextTab, false)
                    }
                    onDeleteItem={handleDeleteOrderItem}
                    onPrint={handlePrint}
                  />
                ))}
              </div>
            </div>
          )}

          <IncomingOrderModal
            key={incomingOrders[0]?.id || (acceptedBanner ? "accepted" : "empty")}
            incomingOrders={incomingOrders}
            acceptedBanner={acceptedBanner}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onClose={() =>
              setDismissedIncomingIds(allAcceptOrders.map((o) => o.id))
            }
            onAccept={(order, prepMinutes) =>
              handleAction(
                order,
                { action: "ACCEPT", prep_minutes: prepMinutes },
                "preparing",
                true
              )
            }
            onReject={(order) =>
              handleAction(order, { action: "CANCEL" }, null, true)
            }
            onDeleteItem={handleDeleteOrderItem}
            onPrint={handlePrint}
            busy={busy}
          />
        </>
      )}

      <PrintableReceipt order={printState.order} mode={printState.mode} />
    </section>
  );
}
