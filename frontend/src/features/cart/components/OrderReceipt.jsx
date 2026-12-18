import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  isFinishedOrder,
  lookupOrder,
  modifyGuestOrderItem,
} from "../hooks/useOrderSubmission";

const labels = {
  PLACED: "Order Received",
  AWAITING_CONFIRMATION: "Order Received (Awaiting Acceptance)",
  ACCEPTED: "Order Accepted",
  PREPARING: "Preparing Your Food",
  READY: "Order Ready",
  RECEIPT: "Receipt Generated",
  DELIVERY: "Out for Delivery",
  COLLECTED: "Delivered",
  REJECTED: "Order Rejected",
  CANCELLED: "Order Cancelled",
  UNCONFIRMED: "Order Not Confirmed",
  NO_SHOW: "Order Not Collected",
};

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const money = (value) => currencyFormatter.format(Number(value || 0));

function formatTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time not available";
  return (
    new Date(value).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }) + " IST"
  );
}

function CustomerOrderProgress({ status }) {
  const completed = {
    PLACED: 1,
    AWAITING_CONFIRMATION: 1,
    ACCEPTED: 2,
    PREPARING: 2,
    READY: 3,
    RECEIPT: 4,
    DELIVERY: 5,
    COLLECTED: 6,
  }[status];
  if (!completed) return null;
  return (
    <ol className="customer-order-progress" aria-label="Order tracking progress">
      {["Accepted", "Preparing", "Ready", "Receipt", "Delivery"].map(
        (label, i) => {
          const stepNumber = i + 2;
          const isDone = completed >= stepNumber;
          return (
            <li
              key={label}
              data-complete={isDone ? "yes" : "no"}
              aria-current={
                completed === stepNumber && status !== "COLLECTED"
                  ? "step"
                  : undefined
              }
            >
              <span aria-hidden="true">{isDone ? "✓" : i + 1}</span>
              <div>
                <strong>{label}</strong>
              </div>
            </li>
          );
        }
      )}
    </ol>
  );
}

function OrderCard({ order, error, onUpdate }) {
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOptions, setMenuOptions] = useState([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [selectedMenuId, setSelectedMenuId] = useState("");
  const [addQty, setAddQty] = useState(1);

  const items = Array.isArray(order.items) ? order.items : [];
  const editableItems = items.filter((item) => !item.is_free);
  const canEdit = Boolean(order.can_edit_items);

  async function openItemPicker() {
    if (pickerOpen) {
      setPickerOpen(false);
      return;
    }
    setPickerOpen(true);
    setEditError("");
    if (menuOptions.length > 0) return;
    setMenuLoading(true);
    try {
      const response = await fetch(
        `/api/menu/public/${order.restaurant_slug}/`,
        { cache: "no-store" }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data?.categories)) {
        throw new Error("Unable to load available food items.");
      }
      const available = data.categories.flatMap((category) =>
        (category.items || [])
          .filter((item) => item.availability === "AVAILABLE")
          .map((item) => ({
            id: item.id,
            name: item.name,
            category: category.name,
            price: item.pricing?.selling_price ?? item.price,
          }))
      );
      setMenuOptions(available);
      if (available.length > 0) {
        setSelectedMenuId(String(available[0].id));
      }
    } catch (err) {
      setEditError(err.message || "Unable to load food items.");
    } finally {
      setMenuLoading(false);
    }
  }

  async function runModify(body) {
    if (editBusy) return;
    setEditBusy(true);
    setEditError("");
    try {
      const updated = await modifyGuestOrderItem(order.restaurant_slug, {
        tracking_token: order.tracking_token,
        ...body,
      });
      onUpdate(updated);
    } catch (err) {
      setEditError(err.message || "Unable to update order.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleAddItem(event) {
    event.preventDefault();
    if (!selectedMenuId) return;
    await runModify({
      action: "ADD",
      menu_item_id: Number(selectedMenuId),
      quantity: Number(addQty) || 1,
    });
    setAddQty(1);
    setPickerOpen(false);
  }

  return (
    <article className="tracking-order-card">
      <div className="tracking-order-heading">
        <div>
          <small>
            {order.restaurant_slug === "meridian" ? "Meridian" : "Amirtham"}
          </small>
          <h3>{order.order_code}</h3>
        </div>
        <span className="tracking-order-amount">{money(order.total)}</span>
      </div>
      <p className="tracking-order-time">Ordered: {formatTime(order.created_at)}</p>
      <p className="tracking-order-status" role="status">
        {labels[order.status] || order.status}
      </p>
      <CustomerOrderProgress status={order.status} />

      {items.length > 0 && (
        <div className="tracking-order-items">
          <div className="tracking-order-items-head">
            <strong>Order Items</strong>
            {canEdit && (
              <button
                type="button"
                className="tracking-add-item-btn"
                disabled={editBusy}
                onClick={openItemPicker}
              >
                <Plus size={14} /> Add Food Item
              </button>
            )}
          </div>

          {items.map((item) => {
            const isOnlyRemaining = editableItems.length <= 1 && !item.is_free;
            return (
              <div
                className="tracking-order-item-row"
                key={item.id || `${item.name}-${item.quantity}`}
              >
                <div>
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <small>{money(item.line_total)}</small>
                </div>
                {canEdit && !item.is_free && (
                  <div className="tracking-item-controls">
                    {item.menu_item_id && (
                      <>
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name} in ${order.order_code}`}
                          disabled={editBusy || item.quantity <= 1}
                          onClick={() =>
                            runModify({
                              action: "SET_QUANTITY",
                              menu_item_id: item.menu_item_id,
                              quantity: item.quantity - 1,
                            })
                          }
                        >
                          −
                        </button>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name} in ${order.order_code}`}
                          disabled={editBusy}
                          onClick={() =>
                            runModify({
                              action: "SET_QUANTITY",
                              menu_item_id: item.menu_item_id,
                              quantity: item.quantity + 1,
                            })
                          }
                        >
                          +
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="tracking-delete-item-btn"
                      aria-label={`Delete ${item.name} from ${order.order_code}`}
                      title={
                        isOnlyRemaining
                          ? "An order must keep at least one item"
                          : `Delete ${item.name}`
                      }
                      disabled={editBusy || isOnlyRemaining}
                      onClick={() =>
                        runModify({
                          action: "DELETE",
                          ...(item.menu_item_id
                            ? { menu_item_id: item.menu_item_id }
                            : { order_item_id: item.id }),
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {canEdit && pickerOpen && (
            <form className="tracking-add-item-form" onSubmit={handleAddItem}>
              {menuLoading ? (
                <p className="cart-note">Loading available dishes...</p>
              ) : menuOptions.length === 0 ? (
                <p className="cart-note">
                  No additional items are currently available to add.
                </p>
              ) : (
                <>
                  <select
                    aria-label="Select food item to add"
                    value={selectedMenuId}
                    disabled={editBusy}
                    onChange={(event) => setSelectedMenuId(event.target.value)}
                  >
                    {menuOptions.map((option) => (
                      <option key={option.id} value={String(option.id)}>
                        {option.category}: {option.name} — {money(option.price)}
                      </option>
                    ))}
                  </select>
                  <div className="tracking-add-item-row">
                    <input
                      type="number"
                      min="1"
                      max="99"
                      aria-label="Quantity to add"
                      value={addQty}
                      disabled={editBusy}
                      onChange={(event) => setAddQty(event.target.value)}
                    />
                    <button type="submit" disabled={editBusy}>
                      {editBusy ? "Updating..." : "Add to Order"}
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      )}

      {editError && (
        <p role="alert" className="cart-warning">
          {editError}
        </p>
      )}

      {order.ready_by && ["ACCEPTED", "PREPARING"].includes(order.status) && (
        <div className="customer-pickup-estimate">
          <strong>Estimated ready time</strong>
          <p>{formatTime(order.ready_by)}</p>
          {Number(order.prep_minutes) > 0 && (
            <small>
              Approximately {order.prep_minutes} minutes preparation time from
              confirmation.
            </small>
          )}
        </div>
      )}
      {order.status === "READY" && (
        <p>Your food is ready. Receipt is being prepared.</p>
      )}
      {order.status === "RECEIPT" && (
        <p>Your receipt has been generated. Order is moving to delivery.</p>
      )}
      {order.status === "DELIVERY" && (
        <p>Your order is ready for delivery / collection.</p>
      )}
      {order.status === "AWAITING_CONFIRMATION" && (
        <p>
          Your order is awaiting restaurant confirmation. You can add or remove
          food items above before it is accepted.
        </p>
      )}
      {error && (
        <p role="alert" className="cart-warning">
          {error} Showing last known status.
        </p>
      )}
    </article>
  );
}

export default function OrderReceipt({
  receipts,
  onUpdate,
  storageFailed,
  onContinue,
}) {
  const [errors, setErrors] = useState({});
  const latest = useRef(receipts);
  useEffect(() => {
    latest.current = receipts;
  }, [receipts]);
  useEffect(() => {
    let active = true,
      timer,
      lastToken = null;
    async function refresh() {
      if (!active) return;
      let delay = 10000;
      const pending = latest.current.filter((order) => !isFinishedOrder(order));
      if (
        pending.length &&
        document.visibilityState === "visible" &&
        navigator.onLine
      ) {
        const index =
          (pending.findIndex((order) => order.tracking_token === lastToken) + 1) %
          pending.length;
        const order = pending[index];
        lastToken = order.tracking_token;
        delay = Math.max(2000, Math.ceil(10000 / pending.length));
        try {
          const data = await lookupOrder(order.restaurant_slug, {
            tracking_token: order.tracking_token,
          });
          if (
            !data ||
            data.tracking_token !== order.tracking_token ||
            data.order_code !== order.order_code
          ) {
            throw new Error("Order status unavailable.");
          }
          if (active) {
            onUpdate(data);
            setErrors((old) => ({ ...old, [order.tracking_token]: "" }));
          }
        } catch (err) {
          if (active) {
            setErrors((old) => ({
              ...old,
              [order.tracking_token]: err.message || "Unable to check status.",
            }));
          }
        }
      }
      if (active) timer = setTimeout(refresh, delay);
    }
    timer = setTimeout(refresh, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [onUpdate]);

  const activeOrders = receipts.filter((order) => !isFinishedOrder(order));

  return (
    <section className="takeaway-checkout tracking-orders" aria-label="My orders">
      <div className="tracking-summary">
        <h2>My Orders</h2>
        <p>
          {activeOrders.length} active {activeOrders.length === 1 ? "order" : "orders"}
        </p>
      </div>
      {storageFailed && (
        <p role="alert" className="cart-warning">
          Tracking could not be saved in this browser. Keep this page open.
        </p>
      )}
      {!activeOrders.length && <p>No active orders right now.</p>}
      {activeOrders.map((order) => (
        <OrderCard
          key={order.tracking_token}
          order={order}
          error={errors[order.tracking_token]}
          onUpdate={onUpdate}
        />
      ))}
      <p className="cart-note">
        Active orders from this browser tab are tracked here. Keep this tab open
        for live updates.
      </p>
      <button type="button" className="primary-button" onClick={onContinue}>
        Continue ordering
      </button>
    </section>
  );
}
