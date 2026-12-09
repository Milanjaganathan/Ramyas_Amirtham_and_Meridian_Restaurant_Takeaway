import {
  useEffect,
  useMemo,
  useState,
} from "react";



const MAX_QUANTITY = 99;

function readCart(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);

    if (!raw) return {};

    const parsed = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([id, quantity]) =>
          /^\d+$/.test(id) &&
          Number.isInteger(quantity) &&
          quantity > 0 &&
          quantity <= MAX_QUANTITY
      )
    );
  } catch {
    return {};
  }
}

export function readRestaurantCart(slug) {
  return slug === "amirtham" || slug === "meridian"
    ? readCart(`${slug}_takeaway_cart_v1`) : {};
}

function toPaise(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    return null;
  }

  const paise = Math.round(amount * 100);

  return Number.isSafeInteger(paise)
    ? paise
    : null;
}

function getPrices(item) {
  if (!item?.pricing) return null;

  const original = toPaise(
    item.pricing.original_price
  );

  const selling = toPaise(
    item.pricing.selling_price
  );

  if (
    original === null ||
    selling === null ||
    selling > original
  ) {
    return null;
  }

  return {
    original,
    selling,
  };
}

function canAdd(item) {
  return Boolean(
    item &&
    item.availability === "AVAILABLE" &&
    getPrices(item)
  );
}

export default function useCart(menuItems = [], enabled = true, restaurantSlug = "amirtham") {
  const storageKey = `${restaurantSlug}_takeaway_cart_v1`;
  const [quantities, setQuantities] =
    useState(() => enabled ? readCart(storageKey) : {});

  useEffect(() => {
    if (!enabled) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(quantities)
      );
    } catch {
      // Cart remains available in memory.
    }
  }, [quantities, enabled, storageKey]);

  const menuIndex = useMemo(
    () =>
      new Map(
        menuItems.map((item) => [
          String(item.id),
          item,
        ])
      ),
    [menuItems]
  );

  const items = useMemo(() => {
    return Object.entries(quantities).map(
      ([id, quantity]) => {
        const item = menuIndex.get(id);

        const prices = getPrices(item);

        const available = canAdd(item);

        const originalPrice =
          prices?.original ?? null;

        const sellingPrice =
          prices?.selling ?? null;

        const freeQuantity = available && item?.pricing?.offer_source === "BOGO"
          ? Math.floor(quantity / 2) : 0;

        return {
          id,

          name:
            item?.name ||
            "Item no longer on menu",

          image: item?.image || null,

          quantity,

          freeQuantity,

          available,

          availability:
            item?.availability || "REMOVED",

          originalPrice:
            originalPrice === null
              ? null
              : originalPrice / 100,

          price:
            sellingPrice === null
              ? null
              : sellingPrice / 100,

          offerLabel:
            item?.pricing?.offer_label || "",

          offerSource:
            item?.pricing?.offer_source || "NONE",

          originalLinePaise:
            available
              ? originalPrice * quantity
              : 0,

          sellingLinePaise:
            available
              ? sellingPrice * (quantity - freeQuantity)
              : 0,
        };
      }
    );
  }, [quantities, menuIndex]);

  const summary = useMemo(() => {
    let itemCount = 0;

    let availableItemCount = 0;

    let originalSubtotalPaise = 0;

    let subtotalPaise = 0;

    let unavailableCount = 0;

    for (const item of items) {
      itemCount += item.quantity;

      if (!item.available) {
        unavailableCount += item.quantity;
        continue;
      }

      availableItemCount += item.quantity;

      originalSubtotalPaise +=
        item.originalLinePaise;

      subtotalPaise +=
        item.sellingLinePaise;
    }

    return {
      itemCount,

      availableItemCount,

      unavailableCount,

      originalSubtotal:
        originalSubtotalPaise / 100,

      subtotal:
        subtotalPaise / 100,

      savings:
        (originalSubtotalPaise -
          subtotalPaise) / 100,

      hasUnavailableItems:
        unavailableCount > 0,

      canCheckout:
        availableItemCount > 0 &&
        unavailableCount === 0,
    };
  }, [items]);

  function getQuantity(itemId) {
    return quantities[String(itemId)] || 0;
  }

  function addItem(itemOrId) {
    if (!enabled) return false;
    const id = String(
      typeof itemOrId === "object"
        ? itemOrId?.id
        : itemOrId
    );

    const item = menuIndex.get(id);

    if (!canAdd(item)) return false;

    setQuantities((previous) => {
      const current = previous[id] || 0;

      if (current >= MAX_QUANTITY) {
        return previous;
      }

      return {
        ...previous,
        [id]: current + 1,
      };
    });

    return true;
  }

  function updateQuantity(itemId, delta) {
    if (!enabled) return false;
    const id = String(itemId);

    if (!Number.isInteger(delta)) {
      return false;
    }

    if (
      delta > 0 &&
      !canAdd(menuIndex.get(id))
    ) {
      return false;
    }

    setQuantities((previous) => {
      const current = previous[id] || 0;

      const next = Math.min(
        MAX_QUANTITY,
        Math.max(0, current + delta)
      );

      if (next === 0) {
        const updated = { ...previous };

        delete updated[id];

        return updated;
      }

      return {
        ...previous,
        [id]: next,
      };
    });

    return true;
  }

  function removeItem(itemId) {
    if (!enabled) return false;
    const id = String(itemId);

    setQuantities((previous) => {
      const updated = { ...previous };

      delete updated[id];

      return updated;
    });
  }

  function clearCart() {
    if (!enabled) return false;
    setQuantities({});
  }

  return {
    items,

    ...summary,

    getQuantity,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,

    maxQuantity: MAX_QUANTITY,
  };
}
