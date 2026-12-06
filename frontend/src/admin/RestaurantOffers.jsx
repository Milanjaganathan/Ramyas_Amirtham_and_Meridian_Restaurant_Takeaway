import { useEffect, useState } from "react";
import {
  Percent,
  Save,
  RefreshCw,
} from "lucide-react";

import { authenticatedFetch } from "./auth";

const EMPTY_FORM = {
  website_offer_active: false,
  website_offer_type: "PERCENTAGE",
  website_offer_value: "0",
  website_offer_label: "",
  website_offer_starts_at: "",
  website_offer_ends_at: "",
};

const currency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(value));

async function request(url, options = {}) {
  const response = await authenticatedFetch(
    url,
    options
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.error ||
      (data && Object.values(data).flat().join(" ")) ||
      "Unable to process restaurant offer."
    );
  }

  if (data === null) {
    throw new Error("Invalid server response.");
  }

  return data;
}

function toLocalInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Date(
    date.getTime() + 330 * 60 * 1000
  ).toISOString().slice(0, 16);
}

function toApiDate(value) {
  if (!value) return null;

  return new Date(
    `${value}:00+05:30`
  ).toISOString();
}

function normalizeForm(data) {
  return {
    website_offer_active:
      Boolean(data.website_offer_active),

    website_offer_type:
      data.website_offer_type || "PERCENTAGE",

    website_offer_value:
      String(data.website_offer_value ?? "0"),

    website_offer_label:
      data.website_offer_label || "",

    website_offer_starts_at:
      toLocalInput(data.website_offer_starts_at),

    website_offer_ends_at:
      toLocalInput(data.website_offer_ends_at),
  };
}

function getOfferStatus(data) {
  if (!data) return "Not loaded";

  if (!data.website_offer_active) {
    return "Disabled";
  }

  const now = Date.now();

  if (
    data.website_offer_ends_at &&
    new Date(
      data.website_offer_ends_at
    ).getTime() <= now
  ) {
    return "Expired";
  }

  if (
    data.website_offer_starts_at &&
    new Date(
      data.website_offer_starts_at
    ).getTime() > now
  ) {
    return "Scheduled";
  }

  return "Active";
}

export default function RestaurantOffers({ restaurantSlug, restaurantName }) {
  const BASE_URL = `/api/menu/restaurants/${restaurantSlug}/restaurant-offer/`;
  const [form, setForm] = useState(EMPTY_FORM);

  const [saved, setSaved] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadOffer() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await request(BASE_URL);

      setSaved(data);
      setForm(normalizeForm(data));

      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOffer();
  }, []);

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    setError("");
    setSuccess("");
  }

  async function saveOffer(event) {
    event.preventDefault();

    if (!saved || loading || saving) return;

    setError("");
    setSuccess("");

    const value = Number(
      form.website_offer_value
    );

    if (
      form.website_offer_value.trim() === "" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 99999999.99
    ) {
      setError("Enter a valid discount value.");
      return;
    }

    if (
      form.website_offer_active &&
      value <= 0
    ) {
      setError(
        "Active offers require a discount greater than zero."
      );
      return;
    }

    if (
      form.website_offer_type === "PERCENTAGE" &&
      value > 100
    ) {
      setError(
        "Percentage discount cannot exceed 100."
      );
      return;
    }

    if (
      form.website_offer_starts_at &&
      form.website_offer_ends_at &&
      form.website_offer_ends_at <=
        form.website_offer_starts_at
    ) {
      setError(
        "End date must be after the start date."
      );
      return;
    }

    setSaving(true);

    try {
      const data = await request(BASE_URL, {
        method: "PATCH",

        body: JSON.stringify({
          website_offer_active:
            form.website_offer_active,

          website_offer_type:
            form.website_offer_type,

          website_offer_value:
            value.toFixed(2),

          website_offer_label:
            form.website_offer_label.trim(),

          website_offer_starts_at:
            toApiDate(
              form.website_offer_starts_at
            ),

          website_offer_ends_at:
            toApiDate(
              form.website_offer_ends_at
            ),
        }),
      });

      setSaved(data);
      setForm(normalizeForm(data));

      setSuccess(
        "Restaurant-wide offer updated."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const offerStatus = getOfferStatus(saved);

  const samplePrice = 200;

  const discountValue = Math.max(
    0,
    Number(form.website_offer_value) || 0
  );

  const sampleDiscount =
    !form.website_offer_active
      ? 0
      : Math.min(
          samplePrice,

          form.website_offer_type ===
            "PERCENTAGE"
            ? samplePrice * discountValue / 100
            : discountValue
        );

  return (
    <section
      className="menu-items-panel"
      style={{ marginBottom: "20px" }}
    >
      <div className="menu-panel-heading">
        <div>
          <h2>Restaurant-wide Promotion</h2>

          <p>
            Configure common website promotions
            for {restaurantName}.
          </p>
        </div>

        <Percent size={22} />
      </div>

      {error && (
        <div
          className="menu-alert menu-alert-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="menu-alert menu-alert-success"
          role="status"
        >
          {success}
        </div>
      )}

      <button
        type="button"
        className="menu-refresh-button"
        onClick={() => {
          if (
            saved &&
            JSON.stringify(form) !==
              JSON.stringify(normalizeForm(saved)) &&
            !window.confirm(
              "Discard unsaved changes and refresh?"
            )
          ) {
            return;
          }

          loadOffer();
        }}
        disabled={loading || saving}
        style={{ marginBottom: "15px" }}
      >
        <RefreshCw size={16} />
        Refresh promotion
      </button>

      {loading ? (
        <div className="menu-loading">
          Loading restaurant promotion...
        </div>
      ) : !saved ? (
        <div className="menu-empty">
          <Percent size={30} />
          <h3>Unable to load promotion</h3>
          <p>Please click Refresh promotion.</p>
        </div>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "16px",
              fontWeight: 600,
            }}
          >
            Saved promotion status:

            <span
              style={{
                color:
                  offerStatus === "Active"
                    ? "#15803d"
                    : "#64748b",
              }}
            >
              {offerStatus}
            </span>
          </div>

          <form
            className="menu-item-form"
            onSubmit={saveOffer}
          >
            <fieldset
              disabled={saving}
              style={{
                border: 0,
                padding: 0,
                margin: 0,
                minWidth: 0,
                display: "grid",
                gap: "15px",
              }}
            >
              <div className="menu-form-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={
                      form.website_offer_active
                    }
                    onChange={(event) =>
                      updateField(
                        "website_offer_active",
                        event.target.checked
                      )
                    }
                  />

                  Enable restaurant-wide offer
                </label>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "15px",
                }}
              >
                <label>
                  Discount type

                  <select
                    value={
                      form.website_offer_type
                    }
                    onChange={(event) =>
                      updateField(
                        "website_offer_type",
                        event.target.value
                      )
                    }
                  >
                    <option value="PERCENTAGE">
                      Percentage discount
                    </option>

                    <option value="FIXED">
                      Fixed amount discount
                    </option>
                  </select>
                </label>

                <label>
                  {form.website_offer_type ===
                  "PERCENTAGE"
                    ? "Discount percentage (%)"
                    : "Discount amount (INR)"}

                  <input
                    type="number"
                    min="0"
                    max={
                      form.website_offer_type ===
                      "PERCENTAGE"
                        ? "100"
                        : "99999999.99"
                    }
                    step="0.01"
                    value={
                      form.website_offer_value
                    }
                    onChange={(event) =>
                      updateField(
                        "website_offer_value",
                        event.target.value
                      )
                    }
                    required
                  />
                </label>
              </div>

              <label>
                Promotional label

                <input
                  maxLength={60}
                  placeholder="Festive Special"
                  value={
                    form.website_offer_label
                  }
                  onChange={(event) =>
                    updateField(
                      "website_offer_label",
                      event.target.value
                    )
                  }
                />
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "15px",
                }}
              >
                <label>
                  Start date and time (IST)

                  <input
                    type="datetime-local"
                    value={
                      form.website_offer_starts_at
                    }
                    onChange={(event) =>
                      updateField(
                        "website_offer_starts_at",
                        event.target.value
                      )
                    }
                  />
                </label>

                <label>
                  End date and time (IST)

                  <input
                    type="datetime-local"
                    value={
                      form.website_offer_ends_at
                    }
                    onChange={(event) =>
                      updateField(
                        "website_offer_ends_at",
                        event.target.value
                      )
                    }
                  />
                </label>
              </div>

              <p style={{ fontSize: "12px" }}>
                Dates are optional. All times use
                Indian Standard Time.
              </p>

              <div className="menu-alert menu-alert-success">
                Sample price: {currency(samplePrice)}
                {" becomes "}
                {currency(
                  samplePrice - sampleDiscount
                )}
                {" - Save "}
                {currency(sampleDiscount)}
              </div>

              <div
                style={{
                  padding: "12px",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  fontSize: "13px",
                  lineHeight: 1.7,
                }}
              >
                <strong>
                  Planned offer priority
                </strong>

                <p>
                  Individual food offer, then category
                  offer, then restaurant-wide offer.
                  Discounts will not be combined.
                </p>
              </div>

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-button"
                  onClick={() => {
                    setForm(normalizeForm(saved));
                    setError("");
                    setSuccess("");
                  }}
                >
                  Reset Changes
                </button>

                <button
                  type="submit"
                  className="menu-save-button"
                >
                  <Save size={17} />

                  {saving
                    ? "Saving..."
                    : "Save Restaurant Offer"}
                </button>
              </div>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}
