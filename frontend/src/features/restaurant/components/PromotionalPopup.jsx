import "./PromotionalPopup.css";
import { useEffect, useId, useRef } from "react";

function PromotionDialog({ title, amount, blocked }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const shownRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog || blocked || shownRef.current || typeof dialog.showModal !== "function") return;

    const timer = window.setTimeout(() => {
      if (dialog.isConnected && !dialog.open) {
        dialog.showModal();
        shownRef.current = true;
      }
    }, 5000);

    return () => {
      window.clearTimeout(timer);
      if (dialog.open) dialog.close();
    };
  }, [blocked]);

  return (
    <dialog className="restaurant-promotion-dialog" ref={dialogRef} aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {amount && <p>{amount} OFF</p>}
      <small>Applicable to eligible items only.</small>

      <button
        type="button"
        className="primary-button"
        onClick={() => {
          dialogRef.current?.close();
          document.getElementById("menu")?.scrollIntoView({ block: "start" });
        }}
      >
        Explore Menu
      </button>
    </dialog>
  );
}

export default function PromotionalPopup({
  restaurantSlug,
  promotion,
  blocked = false,
}) {
  if (!restaurantSlug || promotion?.active !== true) {
    return null;
  }

  const value = Number(promotion.value);

  let amount = "";

  if (Number.isFinite(value) && value > 0) {
    if (promotion.type === "PERCENTAGE" && value <= 100) {
      amount = `${value}%`;
    } else if (promotion.type === "FIXED") {
      amount = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
      }).format(value);
    }
  }

  if (!amount) return null;

  const title = promotion.label || "Special Offer";

  return (
    <PromotionDialog
      key={JSON.stringify([
        restaurantSlug,
        promotion.type,
        promotion.value,
        title,
      ])}
      title={title}
      amount={amount}
      blocked={blocked}
    />
  );
}
