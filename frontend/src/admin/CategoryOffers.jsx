import { useEffect, useState } from "react";
import {
  Layers,
  Pencil,
  Save,
  X,
  RefreshCw,
} from "lucide-react";

import { authenticatedFetch } from "./auth";

const EMPTY_FORM = {
  offer_active: false,
  offer_type: "PERCENTAGE",
  offer_value: "0",
  offer_label: "",
  offer_starts_at: "",
  offer_ends_at: "",
};

const currency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(value));

async function request(url, options = {}) {
  const response = await authenticatedFetch(url, options);

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.error ||
      (data && Object.values(data).flat().join(" ")) ||
      "Unable to process category offer."
    );
  }

  if (data === null) {
    throw new Error("Invalid server response.");
  }

  return data;
}

// Convert API timestamp to Indian local date and time.
function toLocalInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Date(
    date.getTime() + 330 * 60 * 1000
  ).toISOString().slice(0, 16);
}

// Convert Indian local date and time to API timestamp.
function toApiDate(value) {
  if (!value) return null;

  return new Date(
    `${value}:00+05:30`
  ).toISOString();
}

function formatDate(value) {
  if (!value) return "Not specified";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function getOfferStatus(category) {
  if (!category.offer_active) {
    return "Disabled";
  }

  const now = Date.now();

  if (
    category.offer_ends_at &&
    new Date(category.offer_ends_at).getTime() <= now
  ) {
    return "Expired";
  }

  if (
    category.offer_starts_at &&
    new Date(category.offer_starts_at).getTime() > now
  ) {
    return "Scheduled";
  }

  if (!category.is_active) {
    return "Category hidden";
  }

  return "Active";
}

export default function CategoryOffers({ restaurantSlug }) {
  const BASE_URL = `/api/menu/restaurants/${restaurantSlug}/categories/`;
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadCategories() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await request(BASE_URL);

      setCategories(
        Array.isArray(data) ? data : data.results || []
      );

      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  function updateField(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openEditor(category) {
    setError("");
    setSuccess("");
    setEditing(category);

    setForm({
      offer_active: Boolean(category.offer_active),
      offer_type: category.offer_type || "PERCENTAGE",
      offer_value: String(category.offer_value ?? "0"),
      offer_label: category.offer_label || "",
      offer_starts_at: toLocalInput(
        category.offer_starts_at
      ),
      offer_ends_at: toLocalInput(
        category.offer_ends_at
      ),
    });
  }

  function closeEditor() {
    if (saving) return;

    setEditing(null);
    setError("");
  }

  async function saveOffer(event) {
    event.preventDefault();

    if (!editing || saving) return;

    setError("");
    setSuccess("");

    const value = Number(form.offer_value);

    if (
      form.offer_value.trim() === "" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 99999999.99
    ) {
      setError("Enter a valid discount value.");
      return;
    }

    if (form.offer_active && value <= 0) {
      setError(
        "Active offers require a discount greater than zero."
      );
      return;
    }

    if (
      form.offer_type === "PERCENTAGE" &&
      value > 100
    ) {
      setError(
        "Percentage discount cannot exceed 100."
      );
      return;
    }

    if (
      form.offer_starts_at &&
      form.offer_ends_at &&
      form.offer_ends_at <= form.offer_starts_at
    ) {
      setError(
        "End date must be after the start date."
      );
      return;
    }

    setSaving(true);

    try {
      await request(`${BASE_URL}${editing.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          offer_active: form.offer_active,
          offer_type: form.offer_type,
          offer_value: value.toFixed(2),
          offer_label: form.offer_label.trim(),
          offer_starts_at: toApiDate(
            form.offer_starts_at
          ),
          offer_ends_at: toApiDate(
            form.offer_ends_at
          ),
        }),
      });

      setEditing(null);

      const refreshed = await loadCategories();

      if (!refreshed) {
        setError(
          "Offer saved, but the list could not be refreshed."
        );
        return;
      }

      setSuccess("Category offer updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="menu-items-panel"
      style={{ marginBottom: "20px" }}
    >
      <div className="menu-panel-heading">
        <div>
          <h2>Category Offers</h2>

          <p>
            Configure discounts for entire food categories.
          </p>
        </div>

        <Layers size={22} />
      </div>

      {error && !editing && (
        <div
          className="menu-alert menu-alert-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div className="menu-alert menu-alert-success">
          {success}
        </div>
      )}

      <button
        type="button"
        className="menu-refresh-button"
        onClick={loadCategories}
        disabled={loading || saving}
        style={{ marginBottom: "15px" }}
      >
        <RefreshCw size={16} />
        Refresh categories
      </button>

      {loading ? (
        <div className="menu-loading">
          Loading category offers...
        </div>
      ) : categories.length === 0 ? (
        <div className="menu-empty">
          <Layers size={30} />
          <h3>No categories found</h3>
        </div>
      ) : (
        <div className="menu-food-grid">
          {categories.map((category) => {
            const status = getOfferStatus(category);

            return (
              <article
                className="menu-food-card"
                key={category.id}
              >
                <div className="menu-food-details">
                  <h3>{category.name}</h3>

                  <p className="menu-food-category">
                    {category.item_count ?? 0} food items
                  </p>

                  <div className="menu-food-price">
                    <strong>
                      {category.offer_active
                        ? category.offer_type === "FIXED"
                          ? `${currency(
                              category.offer_value
                            )} OFF`
                          : `${Number(
                              category.offer_value
                            )}% OFF`
                        : "No enabled offer"}
                    </strong>
                  </div>

                  <p>
                    {category.offer_label ||
                      "Category promotion"}
                  </p>

                  <p
                    style={{
                      fontWeight: 600,
                      color:
                        status === "Active"
                          ? "#15803d"
                          : "#64748b",
                    }}
                  >
                    {status}
                  </p>

                  {category.offer_active && (
                    <div
                      style={{
                        fontSize: "12px",
                        lineHeight: 1.7,
                      }}
                    >
                      <div>
                        Start:{" "}
                        {formatDate(
                          category.offer_starts_at
                        )}
                      </div>

                      <div>
                        End:{" "}
                        {formatDate(
                          category.offer_ends_at
                        )}
                      </div>
                    </div>
                  )}

                  <div className="menu-food-actions">
                    <button
                      type="button"
                      onClick={() =>
                        openEditor(category)
                      }
                      disabled={saving}
                    >
                      <Pencil size={15} />
                      Configure Offer
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <div
          className="menu-modal-backdrop"
          onClick={closeEditor}
        >
          <section
            className="menu-item-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-offer-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="menu-modal-header">
              <div>
                <span className="menu-eyebrow">
                  CATEGORY OFFER
                </span>

                <h2 id="category-offer-title">
                  {editing.name}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeEditor}
                aria-label="Close"
                disabled={saving}
              >
                <X size={22} />
              </button>
            </div>

            <form
              className="menu-item-form"
              onSubmit={saveOffer}
            >
              {error && (
                <div
                  className="menu-alert menu-alert-error"
                  role="alert"
                >
                  {error}
                </div>
              )}

              <div className="menu-form-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={form.offer_active}
                    onChange={(event) =>
                      updateField(
                        "offer_active",
                        event.target.checked
                      )
                    }
                  />

                  Enable category offer
                </label>
              </div>

              <label>
                Discount type

                <select
                  value={form.offer_type}
                  onChange={(event) =>
                    updateField(
                      "offer_type",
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
                {form.offer_type === "PERCENTAGE"
                  ? "Discount percentage (%)"
                  : "Discount amount (INR)"}

                <input
                  type="number"
                  min="0"
                  max={
                    form.offer_type === "PERCENTAGE"
                      ? "100"
                      : "99999999.99"
                  }
                  step="0.01"
                  required
                  value={form.offer_value}
                  onChange={(event) =>
                    updateField(
                      "offer_value",
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                Promotional label

                <input
                  maxLength={60}
                  value={form.offer_label}
                  placeholder="Category Special"
                  onChange={(event) =>
                    updateField(
                      "offer_label",
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                Start date and time (IST)

                <input
                  type="datetime-local"
                  value={form.offer_starts_at}
                  onChange={(event) =>
                    updateField(
                      "offer_starts_at",
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                End date and time (IST)

                <input
                  type="datetime-local"
                  value={form.offer_ends_at}
                  onChange={(event) =>
                    updateField(
                      "offer_ends_at",
                      event.target.value
                    )
                  }
                />
              </label>

              <p style={{ fontSize: "12px" }}>
                Dates are optional. Leave blank for
                an unrestricted offer period.
                All times use Indian Standard Time.
              </p>

              {form.offer_active &&
                Number(form.offer_value) > 0 && (
                  <div className="menu-alert menu-alert-success">
                    Sample price {currency(150)}
                    {" becomes "}
                    {currency(
                      Math.max(
                        0,
                        150 -
                          (
                            form.offer_type ===
                            "PERCENTAGE"
                              ? 150 *
                                Number(
                                  form.offer_value
                                ) / 100
                              : Number(
                                  form.offer_value
                                )
                          )
                      )
                    )}
                  </div>
                )}

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-button"
                  onClick={closeEditor}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="menu-save-button"
                  disabled={saving}
                >
                  <Save size={17} />

                  {saving
                    ? "Saving..."
                    : "Save Category Offer"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
