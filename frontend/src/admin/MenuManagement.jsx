import MenuVariantManagement from "./MenuVariantManagement";
import MenuGroupManagement from "./MenuGroupManagement";
import { useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Save,
  Utensils,
  ImagePlus,
  RefreshCw,
  Search,
} from "lucide-react";
import { authenticatedFetch } from "./auth";
import "./MenuManagement.css";

async function apiRequest(url, options = {}) {
  const response = await authenticatedFetch(url, options);

  const data =
    response.status === 204
      ? null
      : await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      data?.detail ||
      data?.error ||
      (data && Object.values(data).flat().join(" ")) ||
      "Something went wrong.";

    throw new Error(message);
  }

  return data;
}

const emptyItem = {
  name: "",
  description: "",
  category: "",
  price: "",
  is_veg: true,
  availability: "AVAILABLE",
  is_popular: false,
  is_active: true,
  offer_active: false,
  offer_price: "",
  offer_label: "",
  sort_order: 0,
};

function SessionTimeInput({ label, value, onChange }) {
  const [hour24, minute = "00"] = (value || "00:00").split(":");
  const hourNumber = Number(hour24);
  const hour12 = value ? String(hourNumber % 12 || 12) : "";
  const period = hourNumber >= 12 ? "PM" : "AM";

  function updateTime(hour, nextMinute, nextPeriod) {
    if (!hour) {
      onChange("");
      return;
    }

    const hours =
      Number(hour) % 12 + (nextPeriod === "PM" ? 12 : 0);

    onChange(
      `${String(hours).padStart(2, "0")}:${nextMinute}:00`
    );
  }

  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend>{label}</legend>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
        <select
          aria-label={`${label} hour`}
          value={hour12}
          onChange={(event) =>
            updateTime(event.target.value, minute, period)
          }
        >
          <option value="">--</option>
          {Array.from({ length: 12 }, (_, index) => (
            <option key={index + 1} value={String(index + 1)}>
              {String(index + 1).padStart(2, "0")}
            </option>
          ))}
        </select>

        <select
          aria-label={`${label} minute`}
          value={minute}
          disabled={!value}
          onChange={(event) =>
            updateTime(hour12, event.target.value, period)
          }
        >
          {Array.from({ length: 60 }, (_, index) => {
            const number = String(index).padStart(2, "0");

            return (
              <option key={number} value={number}>
                {number}
              </option>
            );
          })}
        </select>

        <select
          aria-label={`${label} AM or PM`}
          value={period}
          disabled={!value}
          onChange={(event) =>
            updateTime(hour12, minute, event.target.value)
          }
        >
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </fieldset>
  );
}

export default function MenuManagement({ restaurantSlug, restaurantName }) {
  const BASE_URL = `/api/menu/restaurants/${restaurantSlug}`;
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const [categoryName, setCategoryName] = useState("");
  const [categoryOrder, setCategoryOrder] = useState(0);
  const [categoryActive, setCategoryActive] = useState(true);
  const [categoryStart, setCategoryStart] = useState("");
  const [categoryEnd, setCategoryEnd] = useState("");
  const [editingCategory, setEditingCategory] = useState(null);

  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  useEffect(() => {
    return () => {
      if (imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  async function loadMenu() {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const [categoryData, itemData] = await Promise.all([
        apiRequest(`${BASE_URL}/categories/`),
        apiRequest(`${BASE_URL}/items/`),
      ]);

      setCategories(
        Array.isArray(categoryData)
          ? categoryData
          : categoryData.results || []
      );

      setItems(
        Array.isArray(itemData)
          ? itemData
          : itemData.results || []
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
    loadMenu();
  }, []);

  function showSuccess(message) {
    setSuccess(message);
    setError("");

    window.setTimeout(() => {
      setSuccess("");
    }, 3000);
  }

  async function saveCategory(event) {
    event.preventDefault();

    if (!categoryName.trim()) {
      setError("Enter a category name.");
      return;
    }

    if (Boolean(categoryStart) !== Boolean(categoryEnd)) {
      setError("Set both session times or leave both empty.");
      return;
    }

    if (categoryStart && categoryStart === categoryEnd) {
      setError("Session start and end must differ.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const editing = editingCategory !== null;

      const url = editing
        ? `${BASE_URL}/categories/${editingCategory.id}/`
        : `${BASE_URL}/categories/`;

      await apiRequest(url, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({
          name: categoryName.trim(),
          sort_order: Number(categoryOrder),
          is_active: categoryActive,
          available_from: categoryStart || null,
          available_to: categoryEnd || null,
        }),
      });

      setCategoryName("");
      setCategoryOrder(0);
      setCategoryActive(true);
      setCategoryStart("");
      setCategoryEnd("");
      setEditingCategory(null);

      const refreshed = await loadMenu();

      if (!refreshed) {
        setError(
          "Changes saved, but the menu could not be refreshed. Please click Refresh."
        );
        return;
      }

      showSuccess(
        editing ? "Category updated." : "Category created."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEditCategory(category) {
    setEditingCategory(category);
    setCategoryName(category.name);
    setCategoryOrder(category.sort_order);
    setCategoryActive(category.is_active);
    setCategoryStart(category.available_from ?? "");
    setCategoryEnd(category.available_to ?? "");
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete category "${category.name}"?`)) {
      return;
    }

    try {
      await apiRequest(
        `${BASE_URL}/categories/${category.id}/`,
        { method: "DELETE" }
      );

      const refreshed = await loadMenu();

      if (!refreshed) {
        setError(
          "Changes saved, but the menu could not be refreshed. Please click Refresh."
        );
        return;
      }
      showSuccess("Category deleted.");
    } catch (err) {
      setError(err.message);
    }
  }

  function openAddItem() {
    setError("");
    setSuccess("");
    setEditingItem(null);
    setItemForm({
      ...emptyItem,
      category: categories[0]?.id || "",
    });
    setSelectedImage(null);
    setImagePreview("");
    setShowItemForm(true);
  }

  function openEditItem(item) {
    setError("");
    setSuccess("");
    setEditingItem(item);

    setItemForm({
      name: item.name || "",
      description: item.description || "",
      category: item.category,
      price: item.price,
      is_veg: item.is_veg,
      availability: item.availability,
      is_popular: item.is_popular,
      is_active: item.is_active,
      offer_active: item.offer_active,
      offer_price: item.offer_price ?? "",
      offer_label: item.offer_label || "",
      sort_order: item.sort_order ?? 0,
    });

    setSelectedImage(null);
    setImagePreview(item.image || "");
    setShowItemForm(true);
  }

  function updateItemField(field, value) {
    setItemForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    const maxSize = 5 * 1024 * 1024;

    if (!allowedTypes.includes(file.type)) {
      setError("Please select a JPG, PNG or WebP image.");
      event.target.value = "";
      setSelectedImage(null);
      setImagePreview(editingItem?.image || "");
      return;
    }

    if (file.size > maxSize) {
      setError("Image size must not exceed 5 MB.");
      event.target.value = "";
      setSelectedImage(null);
      setImagePreview(editingItem?.image || "");
      return;
    }

    setError("");
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function saveItem(event) {
    event.preventDefault();

    setSaving(true);
    setError("");

    try {
      const formData = new FormData();

      Object.entries(itemForm).forEach(([key, value]) => {
        if (editingItem?.offer_bogo && ["offer_active", "offer_price", "offer_label"].includes(key)) {
          return;
        }
        if (key === "offer_price") {
          formData.append(key, value ?? "");
          return;
        }

        if (key === "description" || key === "offer_label") {
          formData.append(key, value ?? "");
          return;
        }

        if (value !== "" && value !== null && value !== undefined) {
          formData.append(key, value);
        }
      });

      if (selectedImage) {
        formData.append("image", selectedImage);
      }

      const editing = editingItem !== null;

      const url = editing
        ? `${BASE_URL}/items/${editingItem.id}/`
        : `${BASE_URL}/items/`;

      await apiRequest(url, {
        method: editing ? "PATCH" : "POST",
        body: formData,
      });

      setShowItemForm(false);
      setEditingItem(null);
      setItemForm(emptyItem);
      setSelectedImage(null);
      setImagePreview("");

      const refreshed = await loadMenu();

      if (!refreshed) {
        setError(
          "Changes saved, but the menu could not be refreshed. Please click Refresh."
        );
        return;
      }

      showSuccess(
        editing ? "Food item updated." : "Food item added."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`Delete "${item.name}"?`)) {
      return;
    }

    try {
      await apiRequest(
        `${BASE_URL}/items/${item.id}/`,
        { method: "DELETE" }
      );

      const refreshed = await loadMenu();

      if (!refreshed) {
        setError(
          "Changes saved, but the menu could not be refreshed. Please click Refresh."
        );
        return;
      }
      showSuccess("Food item deleted.");
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateAvailability(item, nextStatus) {
    const allowedStatuses = [
      "AVAILABLE",
      "TEMP_UNAVAILABLE",
      "SOLD_OUT",
    ];

    if (
      !allowedStatuses.includes(nextStatus) ||
      nextStatus === item.availability ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      await apiRequest(
        `${BASE_URL}/items/${item.id}/`,
        {
          method: "PATCH",
          body: JSON.stringify({
            availability: nextStatus,
          }),
        }
      );

      const refreshed = await loadMenu();

      if (!refreshed) {
        setError(
          "Changes saved, but the menu could not be refreshed. Please click Refresh."
        );
        return;
      }
      showSuccess("Availability updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const filteredItems = items.filter((item) => {
    const matchesCategory =
      selectedCategory === "all" ||
      String(item.category) === String(selectedCategory);

    const matchesSearch = (item.name || "")
      .toLowerCase()
      .includes(search.toLowerCase());

    return matchesCategory && matchesSearch;
  });

  return (
    <div className="menu-management">
      <div className="menu-page-header">
        <div>
          <span className="menu-eyebrow">{restaurantName.toUpperCase()} WEBSITE</span>
          <h1>Menu Management</h1>
          <p>Manage food categories, items, images and prices.</p>
        </div>

        <button
          type="button"
          className="menu-refresh-button"
          onClick={loadMenu}
          disabled={loading}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      {error && !showItemForm && (
        <div className="menu-alert menu-alert-error">
          {error}
        </div>
      )}

      {success && (
        <div className="menu-alert menu-alert-success">
          {success}
        </div>
      )}

      <MenuGroupManagement baseUrl={BASE_URL} categories={categories} apiRequest={apiRequest} />
      <MenuVariantManagement key={BASE_URL} baseUrl={BASE_URL} items={items} apiRequest={apiRequest} />

      <section className="menu-category-panel">
        <div className="menu-panel-heading">
          <div>
            <h2>Food Categories</h2>
            <p>Create and organize your menu categories.</p>
          </div>

          <span className="menu-count">
            {categories.length} categories
          </span>
        </div>

        <form className="menu-category-form" onSubmit={saveCategory}>
          <label className="admin-category-field">
            <span>Category name</span>
          <input
            value={categoryName}
            onChange={(event) =>
              setCategoryName(event.target.value)
            }
            placeholder="Category name (e.g. Biriyani)"
            required
          />
          </label>

          <label className="admin-category-field">
            <span>Display order (lower number first)</span>
          <input
            type="number"
            min="0"
            value={categoryOrder}
            onChange={(event) =>
              setCategoryOrder(event.target.value)
            }
            aria-label="Category display order"
            title="Display order"
          />
          </label>

          <SessionTimeInput
            label="Session Start (IST)"
            value={categoryStart}
            onChange={setCategoryStart}
          />

          <SessionTimeInput
            label="Session End (IST)"
            value={categoryEnd}
            onChange={setCategoryEnd}
          />

          <label className="menu-form-checks">
            <input
              type="checkbox"
              checked={categoryActive}
              onChange={(event) =>
                setCategoryActive(event.target.checked)
              }
            />
            Show on website
          </label>

          <button type="submit" disabled={saving}>
            <Save size={16} />
            {editingCategory ? "Update Category" : "Add Category"}
          </button>

          {editingCategory && (
            <button
              type="button"
              className="menu-cancel-button"
              onClick={() => {
                setEditingCategory(null);
                setCategoryName("");
                setCategoryOrder(0);
                setCategoryActive(true);
                setCategoryStart("");
                setCategoryEnd("");
              }}
            >
              Cancel
            </button>
          )}
        </form>

        <div className="menu-category-list">
          {categories.map((category) => (
            <div className="menu-category-chip" key={category.id}>
              <span>{category.name}</span>
              <small>
                {category.item_count ?? 0} items
                {" - "}
                {category.is_active ? "Active" : "Inactive"}
              </small>

              <button
                type="button"
                title="Edit category"
                onClick={() => startEditCategory(category)}
              >
                <Pencil size={15} />
              </button>

              <button
                type="button"
                title="Delete category"
                onClick={() => deleteCategory(category)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}

          {categories.length === 0 && !loading && (
            <p className="menu-empty-small">
              No categories yet. Create your first category above.
            </p>
          )}
        </div>
      </section>

      <section className="menu-items-panel">
        <div className="menu-panel-heading">
          <div>
            <h2>Food Items</h2>
            <p>Add and update the food displayed on your website.</p>
          </div>

          <button
            type="button"
            className="menu-add-button"
            onClick={openAddItem}
            disabled={categories.length === 0}
          >
            <Plus size={18} />
            Add Food Item
          </button>
        </div>

        <div className="menu-toolbar">
          <div className="menu-search">
            <Search size={17} />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search food items..."
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(event) =>
              setSelectedCategory(event.target.value)
            }
          >
            <option value="all">All categories</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="menu-loading">Loading menu...</div>
        ) : filteredItems.length === 0 ? (
          <div className="menu-empty">
            <Utensils size={35} />
            <h3>No food items found</h3>
            <p>
              Create a category first, then add food items here.
            </p>
          </div>
        ) : (
          <div className="menu-food-grid">
            {filteredItems.map((item) => (
              <article className="menu-food-card" data-availability={item.availability} data-visible={item.is_active && categories.some(category => String(category.id) === String(item.category) && category.is_active) ? "yes" : "no"} key={item.id}>
                <div className="menu-food-image">
                  {item.image ? (
                    <img src={item.image} alt={item.name} />
                  ) : (
                    <div className="menu-no-image">
                      <ImagePlus size={30} />
                      <span>No image</span>
                    </div>
                  )}

                  {item.is_popular && (
                    <span className="menu-popular-tag">
                      Popular
                    </span>
                  )}
                </div>

                <div className="menu-food-details">
                  <div className="menu-food-title-row">
                    <h3>{item.name}</h3>

                    <span
                      className={`menu-food-type ${
                        item.is_veg ? "veg" : "nonveg"
                      }`}
                    >
                      {item.is_veg ? "VEG" : "NON-VEG"}
                    </span>
                  </div>

                  <p className="menu-food-category">
                    {item.category_name}
                  </p>

                  <div
                    className="admin-visibility-pill"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12px",
                      fontWeight: 600,
                      marginBottom: "8px",
                      color:
                        item.is_active &&
                        categories.some(
                          (category) =>
                            String(category.id) === String(item.category) &&
                            category.is_active
                        )
                          ? "#15803d"
                          : "#b91c1c",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: "7px",
                        height: "7px",
                        borderRadius: "50%",
                        background: "currentColor",
                      }}
                    />

                    {!item.is_active
                      ? "Hidden from website"
                      : categories.some(
                          (category) =>
                            String(category.id) === String(item.category) &&
                            category.is_active
                        )
                      ? "Visible on website"
                      : "Hidden - category inactive"}
                  </div>

                  <p className="menu-food-description">
                    {item.description || "No description added."}
                  </p>

                  <div className="menu-food-price">
                    {item.offer_active &&
                    item.offer_price !== null &&
                    item.offer_price !== "" ? (
                      <>
                        <strong>₹{item.offer_price}</strong>
                        <del>₹{item.price}</del>
                      </>
                    ) : (
                      <strong>₹{item.price}</strong>
                    )}
                  </div>

                  {item.offer_active && item.offer_bogo && (
                    <small>Buy 1 Get 1 Free</small>
                  )}
                  <div className="menu-food-status-row">
                    <span
                      className={`menu-availability ${
                        item.availability === "AVAILABLE"
                          ? "available"
                          : "unavailable"
                      }`}
                    >
                      {{AVAILABLE:"Available", TEMP_UNAVAILABLE:"Unavailable", SOLD_OUT:"Sold Out"}[item.availability] || item.availability}
                    </span>

                    <select
                      className="menu-toggle-button"
                      value={item.availability}
                      aria-label={`Availability for ${item.name}`}
                      disabled={saving || loading}
                      onChange={(event) =>
                        updateAvailability(item, event.target.value)
                      }
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="TEMP_UNAVAILABLE">
                        Unavailable
                      </option>
                      <option value="SOLD_OUT">Sold Out</option>
                    </select>
                  </div>

                  <div className="menu-food-actions">
                    <button
                      type="button"
                      onClick={() => openEditItem(item)}
                    >
                      <Pencil size={15} /> Edit
                    </button>

                    <button
                      type="button"
                      className="delete"
                      onClick={() => deleteItem(item)}
                    >
                      <Trash2 size={15} /> Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {showItemForm && (
        <div
          className="menu-modal-backdrop"
          onClick={() => { setError(""); setShowItemForm(false); }}
        >
          <section
            className="menu-item-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="menu-modal-header">
              <div>
                <span className="menu-eyebrow">MENU ITEM</span>
                <h2>
                  {editingItem ? "Edit Food Item" : "Add Food Item"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => { setError(""); setShowItemForm(false); }}
                aria-label="Close"
              >
                <X size={22} />
              </button>
            </div>

            <form onSubmit={saveItem} className="menu-item-form">
              {error && (
                <div
                  className="menu-alert menu-alert-error"
                  role="alert"
                  aria-live="assertive"
                >
                  {error}
                </div>
              )}
              <label>
                Food name *
                <input
                  value={itemForm.name}
                  onChange={(event) =>
                    updateItemField("name", event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Category *
                <select
                  value={itemForm.category}
                  onChange={(event) =>
                    updateItemField("category", event.target.value)
                  }
                  required
                >
                  <option value="">Select category</option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Description
                <textarea
                  rows="3"
                  value={itemForm.description}
                  onChange={(event) =>
                    updateItemField("description", event.target.value)
                  }
                />
              </label>

              <div className="menu-form-two-columns">
                <label>
                  Price (₹) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={itemForm.price}
                    onChange={(event) =>
                      updateItemField("price", event.target.value)
                    }
                    required
                  />
                </label>

                <label>
                  Availability
                  <select
                    value={itemForm.availability}
                    onChange={(event) =>
                      updateItemField(
                        "availability",
                        event.target.value
                      )
                    }
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="TEMP_UNAVAILABLE">
                      Unavailable
                    </option>
                    <option value="SOLD_OUT">Sold Out</option>
                  </select>
                </label>
              </div>

              <label>
                Food image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                />
              </label>

              {imagePreview && (
                <div className="menu-image-preview-container">
                  <img
                    className="menu-image-preview"
                    src={imagePreview}
                    alt="Food preview"
                    onError={() =>
                      setError("Image preview could not be loaded.")
                    }
                  />
                  <span>
                    {selectedImage
                      ? selectedImage.name
                      : "Current food image"}
                  </span>
                </div>
              )}

              <div className="menu-form-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={itemForm.is_veg}
                    onChange={(event) =>
                      updateItemField("is_veg", event.target.checked)
                    }
                  />
                  Vegetarian
                </label>

                <label>
                  <input
                    type="checkbox"
                    checked={itemForm.is_popular}
                    onChange={(event) =>
                      updateItemField(
                        "is_popular",
                        event.target.checked
                      )
                    }
                  />
                  Popular item
                </label>

                <label>
                  <input
                    type="checkbox"
                    checked={itemForm.is_active}
                    onChange={(event) =>
                      updateItemField(
                        "is_active",
                        event.target.checked
                      )
                    }
                  />
                  Show on website
                </label>

                {!editingItem?.offer_bogo && <label>
                  <input
                    type="checkbox"
                    checked={itemForm.offer_active}
                    onChange={(event) =>
                      updateItemField(
                        "offer_active",
                        event.target.checked
                      )
                    }
                  />
                  Enable offer price
                </label>}
              </div>

              {editingItem?.offer_bogo && (
                <p>Buy 1 Get 1 offer is managed in Offers &amp; Pricing.</p>
              )}
              {!editingItem?.offer_bogo && itemForm.offer_active && (
                <div className="menu-form-two-columns">
                  <label>
                    Offer price (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={itemForm.offer_price}
                      onChange={(event) =>
                        updateItemField(
                          "offer_price",
                          event.target.value
                        )
                      }
                      required
                    />
                  </label>

                  <label>
                    Offer label
                    <input
                      value={itemForm.offer_label}
                      onChange={(event) =>
                        updateItemField(
                          "offer_label",
                          event.target.value
                        )
                      }
                      placeholder="Special Offer"
                    />
                  </label>
                </div>
              )}

              <label>
                Display order
                <input
                  type="number"
                  min="0"
                  value={itemForm.sort_order}
                  onChange={(event) =>
                    updateItemField("sort_order", event.target.value)
                  }
                />
              </label>

              <div className="menu-modal-actions">
                <button
                  type="button"
                  className="menu-cancel-button"
                  onClick={() => { setError(""); setShowItemForm(false); }}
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
                    : editingItem
                    ? "Update Food"
                    : "Save Food"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
