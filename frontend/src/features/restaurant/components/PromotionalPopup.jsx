import { useEffect, useId, useRef } from "react";

function PromotionDialog({ title, amount }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (!dialog.open) dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {amount && <p>{amount} OFF</p>}

      <button
        type="button"
        className="primary-button"
        onClick={() => dialogRef.current?.close()}
      >
        Explore Menu
      </button>
    </dialog>
  );
}

export default function PromotionalPopup({
  restaurantSlug,
  promotion,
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
    />
  );
}