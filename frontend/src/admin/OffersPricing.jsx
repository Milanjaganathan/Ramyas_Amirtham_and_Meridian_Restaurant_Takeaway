import { useEffect, useState } from "react";
import {
  Tags,
  Search,
  RefreshCw,
  Pencil,
  Save,
  X,
} from "lucide-react";

import { authenticatedFetch } from "./auth";
import "./MenuManagement.css";
import CategoryOffers from "./CategoryOffers";
import RestaurantOffers from "./RestaurantOffers";

const BASE_URL = "/api/menu/items/";

const currency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(value));

async function request(url, options = {}) {
  const response = await authenticatedFetch(url, options);

  const data =
    response.status === 204
      ? null
      : await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.error ||
      (data && Object.values(data).flat().join(" ")) ||
      "Request failed."
    );
  }

  if (response.status !== 204 && data === null) {
    throw new Error("Invalid server response.");
  }

  return data;
}

function hasOffer(item) {
  return (
    item.offer_active &&
    item.offer_price !== null &&
    item.offer_price !== "" &&
    item.offer_price !== undefined
  );
}

export default function OffersPricing() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editing, setEditing] = useState(null);
  const [offerPrice, setOfferPrice] = useState("");
  const [offerLabel, setOfferLabel] = useState("");
  const [offerActive, setOfferActive] = useState(true);

  async function loadItems() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await request(BASE_URL);

      setItems(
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
    loadItems();
  }, []);

  const activeCount = items.filter(hasOffer).length;

  const filteredItems = items.filter((item) => {
    const matchesSearch = [
      item.name,
      item.category_name,
    ].some((value) =>
      String(value || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );

    const matchesFilter =
      filter === "all" ||
      (filter === "active" && hasOffer(item)) ||
      (filter === "inactive" && !hasOffer(item));

    return matchesSearch && matchesFilter;
  });

  function openEditor(item) {
    setError("");
    setSuccess("");
    setEditing(item);
    setOfferPrice(item.offer_price ?? "");
    setOfferLabel(item.offer_label || "");
    setOfferActive(true);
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

    if (
      offerActive &&
      (
        offerPrice.trim() === "" ||
        !Number.isFinite(Number(offerPrice)) ||
        Number(offerPrice) < 0 ||
        Number(offerPrice) > Number(editing.price)
      )
    ) {
      setError(
        "Enter a valid offer price not exceeding the original price."
      );
      return;
    }

    setSaving(true);

    try {
      await request(`${BASE_URL}${editing.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          offer_active: offerActive,
          offer_price: offerActive ? offerPrice : null,
          offer_label: offerActive ? offerLabel.trim() : "",
        }),
      });

      setEditing(null);

      const refreshed = await loadItems();

      if (!refreshed) {
        setError(
          "Offer saved, but the list could not be refreshed."
        );
        return;
      }

      setSuccess(
        offerActive ? "Offer updated." : "Offer removed."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="menu-management">
      <div className="menu-page-header">
        <div>
          <span className="menu-eyebrow">
            AMIRTHAM WEBSITE
          </span>

          <h1>Offers & Pricing</h1>

          <p>
            Manage individual food offers and special prices.
          </p>
        </div>

        <button
          type="button"
          className="menu-refresh-button"
          onClick={loadItems}
          disabled={loading || saving}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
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

      <section
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        {[
          ["Food items", items.length],
          ["Active offers", activeCount],
          ["No active offer", items.length - activeCount],
        ].map(([label, count]) => (
          <div
            className="menu-category-panel"
            key={label}
          >
            <p>{label}</p>
            <h2>{count}</h2>
          </div>
        ))}
      </section>

      <RestaurantOffers />

      <CategoryOffers />

      <section className="menu-items-panel">
        <div className="menu-panel-heading">
          <div>
            <h2>Individual Food Offers</h2>
            <p>
              Configure special prices without changing
              original menu prices.
            </p>
          </div>

          <Tags size={22} />
        </div>

        <div className="menu-toolbar">
          <div className="menu-search">
            <Search size={17} />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search food or category..."
            />
          </div>

          <select
            value={filter}
            aria-label="Filter offers"
            onChange={(event) =>
              setFilter(event.target.value)
            }
          >
            <option value="all">All food items</option>
            <option value="active">Active offers</option>
            <option value="inactive">No active offer</option>
          </select>
        </div>

        {loading ? (
          <div className="menu-loading">
            Loading offers...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="menu-empty">
            <Tags size={32} />
            <h3>No matching food items</h3>
          </div>
        ) : (
          <div className="menu-food-grid">
            {filteredItems.map((item) => (
              <article
                className="menu-food-card"
                key={item.id}
              >
                <div className="menu-food-details">
                  <h3>{item.name}</h3>

                  <p className="menu-food-category">
                    {item.category_name}
                  </p>

                  <div className="menu-food-price">
                    {hasOffer(item) ? (
                      <>
                        <strong>
                          {currency(item.offer_price)}
                        </strong>

                        <del>{currency(item.price)}</del>
                      </>
                    ) : (
                      <strong>
                        {currency(item.price)}
                      </strong>
                    )}
                  </div>

                  <p>
                    {hasOffer(item)
                      ? item.offer_label || "Special Offer"
                      : "No active offer"}
                  </p>

                  <small>
                    {!item.is_active
                      ? "Food item hidden"
                      : "Food item enabled"}
                  </small>

                  <div className="menu-food-actions">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => openEditor(item)}
                    >
                      <Pencil size={15} />

                      {hasOffer(item)
                        ? "Edit Offer"
                        : "Add Offer"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {editing && (
        <div
          className="menu-modal-backdrop"
          onClick={closeEditor}
        >
          <section
            className="menu-item-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <div className="menu-modal-header">
              <div>
                <span className="menu-eyebrow">
                  FOOD OFFER
                </span>

                <h2 id="offer-title">
                  {editing.name}
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close"
                onClick={closeEditor}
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

              <label>
                Original price

                <input
                  value={currency(editing.price)}
                  readOnly
                />
              </label>

              <div className="menu-form-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={offerActive}
                    onChange={(event) =>
                      setOfferActive(event.target.checked)
                    }
                  />

                  Enable special offer
                </label>
              </div>

              {offerActive ? (
                <>
                  <label>
                    Offer price (INR)

                    <input
                      type="number"
                      min="0"
                      max={editing.price}
                      step="0.01"
                      value={offerPrice}
                      onChange={(event) =>
                        setOfferPrice(event.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Promotional label

                    <input
                      value={offerLabel}
                      maxLength={60}
                      placeholder="Special Offer"
                      onChange={(event) =>
                        setOfferLabel(event.target.value)
                      }
                    />
                  </label>

                  {offerPrice !== "" &&
                    Number(editing.price) > 0 &&
                    Number(offerPrice) >= 0 &&
                    Number(offerPrice) <= Number(editing.price) && (
                      <div className="menu-alert menu-alert-success">
                        Customer saves{" "}
                        {currency(
                          Number(editing.price) -
                          Number(offerPrice)
                        )}
                        {" ("}
                        {(
                          (
                            1 -
                            Number(offerPrice) /
                            Number(editing.price)
                          ) * 100
                        ).toFixed(1)}
                        {"%)"}
                      </div>
                    )}
                </>
              ) : (
                <p>
                  Saving will remove the special price
                  and promotional label.
                </p>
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
                    : offerActive
                    ? "Save Offer"
                    : "Remove Offer"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}