import {
  useCallback,
  useEffect,
  useState,
} from "react";


const REQUEST_TIMEOUT = 15000;

const DEBOUNCE_DELAY = 350;

const MONEY_FIELDS = [
  "original_subtotal",
  "discounted_subtotal",
  "discount_amount",
  "discount_percent",
  "gst_percent",
  "gst_base",
  "gst_amount",
  "total",
];

function validMoney(value) {
  return (
    typeof value === "string" &&
    /^\d+\.\d{2}$/.test(value) &&
    Number.isFinite(Number(value))
  );
}

function validateResponse(data, requestedItems, restaurantSlug) {
  if (
    !data ||
    data.restaurant_slug !== restaurantSlug ||
    data.currency !== "INR" ||
    data.payment_method !== "PAY_AT_COUNTER" ||
    !Array.isArray(data.items)
  ) {
    return false;
  }

  if (
    !MONEY_FIELDS.every(
      (field) => validMoney(data[field])
    )
  ) {
    return false;
  }

  if (data.items.length !== requestedItems.length) {
    return false;
  }

  const expectedItems = new Map(
    requestedItems.map((item) => [
      String(item.menu_item_id),
      item.quantity,
    ])
  );

  for (const item of data.items) {
    const id = String(item.menu_item_id);

    if (
      !expectedItems.has(id) ||
      expectedItems.get(id) !== item.quantity ||
      !validMoney(item.original_unit_price) ||
      !validMoney(item.unit_price) ||
      !validMoney(item.line_total) ||
      !validMoney(item.savings_amount)
    ) {
      return false;
    }

    const free = item.free_quantity ?? 0;
    const expectedFree = item.offer_source === "BOGO"
      ? Math.floor(item.quantity / 2) : 0;
    if (!Number.isInteger(free) || free !== expectedFree) return false;
    if (item.offer_source === "BOGO") {
      const unit = Math.round(Number(item.unit_price) * 100);
      const original = Math.round(Number(item.original_unit_price) * 100);
      const line = Math.round(Number(item.line_total) * 100);
      const savings = Math.round(Number(item.savings_amount) * 100);
      if (unit !== original || unit <= 0 ||
          line !== unit * (item.quantity - free) || savings !== unit * free) {
        return false;
      }
    }

    expectedItems.delete(id);
  }

  return expectedItems.size === 0;
}

function getErrorMessage(response, payload) {
  if (response.status === 429) {
    return "Too many requests. Please try again shortly.";
  }

  if (response.status >= 500) {
    return "Unable to calculate the bill right now.";
  }

  if (Array.isArray(payload?.message)) {
    return payload.message.join(" ");
  }

  if (typeof payload?.message === "string") {
    return payload.message;
  }

  if (typeof payload?.detail === "string") {
    return payload.detail;
  }

  return "Unable to verify cart pricing.";
}

export default function useCartPricing(
  cart,
  {
    enabled = true,
    restaurantSlug = "amirtham",
    menuVersion = "",
    menuStale = false,
  } = {}
) {
  const [revision, setRevision] = useState(0);

  const [result, setResult] = useState({
    key: null,
    data: null,
    error: "",
  });

  const requestItems = cart.items
    .map((item) => ({
      menu_item_id: String(item.id),
      quantity: item.quantity,
    }))
    .sort((a, b) =>
      a.menu_item_id.localeCompare(
        b.menu_item_id
      )
    );

  const requestBody = JSON.stringify({
    items: requestItems,
  });

  const requestKey = JSON.stringify([
    restaurantSlug,
    requestBody,
    menuVersion,
    revision,
  ]);

  const eligible = Boolean(
    enabled &&
    !menuStale &&
    cart.canCheckout &&
    requestItems.length > 0
  );

  const refreshPricing = useCallback(() => {
    setRevision((previous) => previous + 1);
  }, []);

  useEffect(() => {
    if (!eligible) {
      setResult({
        key: null,
        data: null,
        error: "",
      });

      return;
    }

    let active = true;

    let timedOut = false;

    let timeoutId;

    const controller = new AbortController();

    setResult({
      key: null,
      data: null,
      error: "",
    });

    async function loadPricing() {
      timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, REQUEST_TIMEOUT);

      try {
        const response = await fetch(
          `/api/restaurants/${restaurantSlug}/cart/price/`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",

              Accept: "application/json",
            },

            body: requestBody,

            cache: "no-store",

            signal: controller.signal,
          }
        );

        const payload = await response
          .json()
          .catch(() => null);

        if (timedOut) {
          throw new Error(
            "Pricing request timed out."
          );
        }

        if (
          !response.ok ||
          payload?.success !== true
        ) {
          throw new Error(
            getErrorMessage(
              response,
              payload
            )
          );
        }

        const submittedItems =
          JSON.parse(requestBody).items;

        if (
          !validateResponse(
            payload.data,
            submittedItems, restaurantSlug
          )
        ) {
          throw new Error(
            "Invalid pricing response received."
          );
        }

        if (!active) return;

        setResult({
          key: requestKey,
          data: payload.data,
          error: "",
        });
      } catch (error) {
        if (!active) return;

        if (
          controller.signal.aborted &&
          !timedOut
        ) {
          return;
        }

        setResult({
          key: requestKey,

          data: null,

          error: timedOut
            ? "Pricing request timed out. Please retry."
            : error instanceof Error
              ? error.message
              : "Unable to calculate the bill.",
        });
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const debounceId = setTimeout(
      loadPricing,
      DEBOUNCE_DELAY
    );

    return () => {
      active = false;

      clearTimeout(debounceId);

      clearTimeout(timeoutId);

      controller.abort();
    };
  }, [
    eligible,
    restaurantSlug,
    requestBody,
    requestKey,
  ]);

  const isCurrent = Boolean(
    eligible &&
    result.key === requestKey
  );

  const pricing = isCurrent
    ? result.data
    : null;

  const pricingError = isCurrent
    ? result.error
    : "";

  const pricingLoading = Boolean(
    eligible &&
    !isCurrent
  );

  return {
    pricing,

    pricingLoading,

    pricingError,

    refreshPricing,

    pricingVerified: Boolean(
      eligible &&
      pricing &&
      !pricingError
    ),
  };
}
