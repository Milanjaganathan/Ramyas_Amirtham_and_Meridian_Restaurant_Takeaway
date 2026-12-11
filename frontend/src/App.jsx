import { menuVariantCards, variantNameLookup } from "./features/restaurant/hooks/menuVariantCards";
import { menuGroupNavigation } from "./features/restaurant/hooks/menuGroupNavigation";
import {
  useEffect as useCartDialogEffect,
  useRef as useCartDialogRef,
} from "react";
import {
  ShoppingCart as CartIcon,
  ShoppingBag as CartBagIcon,
  X as CartCloseIcon,
  Trash2 as CartRemoveIcon,
} from "lucide-react";
import useCart, { readRestaurantCart } from "./features/cart/hooks/useCart";
import useCartPricing from "./features/cart/hooks/useCartPricing";
import CheckoutForm from "./features/cart/components/CheckoutForm";
import OrderReceipt from "./features/cart/components/OrderReceipt";
import useOrderSubmission, { isFinishedOrder } from "./features/cart/hooks/useOrderSubmission";

import { useLayoutEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Search,
  RefreshCw,
  Mail,

  ChevronDown,
  Clock,
  Leaf,
  MapPin,



  Utensils,

  Phone,
  Menu,

  AlertCircle,
  Headset,
} from "lucide-react";

import useRestaurant from "./features/restaurant/hooks/useRestaurant";

import amirthamOfficialLogo from "./assets/amirtham-brand-reference.webp";
import meridianOfficialLogo from "./assets/ramyas-official/meridian-official.webp";
import meridianAmberLogo from "./assets/meridian-amber-logo.webp";
import { Sunrise, MoonStar, CupSoda, Soup, Sandwich, CookingPot, CakeSlice, ConciergeBell } from "lucide-react";
import "./App.css";
import MeridianHero from "./features/restaurant/components/MeridianHero";
import AmirthamHero from "./features/restaurant/components/AmirthamHero";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const money = (value) => currencyFormatter.format(Number(value || 0));
const EMPTY_CATEGORIES = [];

function Header({ restaurant, embedded = false }) {
  const meridian = restaurant.slug === "meridian";
  const address = restaurant.address || "13-D/2, Williams Road, Cantonment, Tiruchirappalli – 620001, Tamil Nadu";
  const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${meridian ? "Meridian" : "Amirtham"} Restaurant, Ramyas Hotels, ${address}`);
  return (
    <header className={`site-header${embedded ? " hospitality-header" : ""}`} data-restaurant={restaurant.slug}>
      <div className="header-inner">
        <a href="#home" className="brand" aria-label={`${restaurant.name} home`}>
          <img src={meridian ? (embedded ? meridianAmberLogo : meridianOfficialLogo) : amirthamOfficialLogo} alt={restaurant.name} className="brand-logo" />
        </a>
        <nav className="ramyas-brand-nav" aria-label="Choose restaurant">
          <div className="ramyas-brand-links">
            <a href="/amirtham" aria-current={!meridian ? "page" : undefined}>Amirtham</a>
            <a href="/meridian" aria-current={meridian ? "page" : undefined}>Meridian</a>
          </div>
        </nav>
        <div className="header-right">
          <span className="veg-pill"><Leaf size={15} aria-hidden="true" />{meridian ? "Veg & Non-Veg" : "Pure Veg"}</span>
          <details className="hospitality-location">
            <summary className="location-pill"><MapPin size={17} aria-hidden="true" /><span>Trichy</span><ChevronDown size={14} aria-hidden="true" /></summary>
            <div className="hospitality-location-panel"><strong>Ramyas Hotels</strong><p>{address}</p><a href={maps} target="_blank" rel="noopener noreferrer">Get Directions</a></div>
          </details>
        </div>
      </div>
    </header>
  );
}

function Hero({ restaurant, children }) {
  const promo = restaurant.promotion?.active ? (
    <div className="hero-offer">
      <strong>{restaurant.promotion.type === "FIXED" ? money(restaurant.promotion.value) : `${Number(restaurant.promotion.value)}%`}</strong>
      <span>SELECTED ITEMS</span><span>SPECIAL OFFER</span>
    </div>
  ) : null;
  const HeroComponent = restaurant.slug === "meridian" ? MeridianHero : AmirthamHero;
  return <HeroComponent restaurant={restaurant} header={<Header restaurant={restaurant} embedded />} promotion={promo}>{children}</HeroComponent>;
}

function amberCategoryIcon(name) {
  const value = String(name || "").toLowerCase();
  if (/breakfast|tiffin/.test(value)) return Sunrise;
  if (/dinner/.test(value)) return MoonStar;
  if (/beverage|drink|juice|tea|coffee/.test(value)) return CupSoda;
  if (/salad|vegetable/.test(value)) return Leaf;
  if (/bread|roti|naan|chapati/.test(value)) return Sandwich;
  if (/dessert|sweet|cake|ice cream/.test(value)) return CakeSlice;
  if (/curry|gravy/.test(value)) return CookingPot;
  if (/rice|noodle|biryani|biriyani|soup/.test(value)) return Soup;
  if (/lunch|meal/.test(value)) return ConciergeBell;
  return Utensils;
}

function CategoryStrip({ categories, onSelect, amirtham = false, selectedCategory }) {
  if (!amirtham) {
    return (
      <section className="amber4-category-panel" aria-label="Menu categories">
        <h2 className="amber4-category-title">Explore Our Menu</h2>
        <div className="amber4-categories">
          {categories.map((category) => {
            const Icon = amberCategoryIcon(category.name);
            return <button key={category.id} type="button" className="amber4-category" aria-pressed={selectedCategory === String(category.id)} onClick={() => onSelect(String(category.id))} title={category.name}>
              <Icon size={31} strokeWidth={1.6} aria-hidden="true" />
              <span>{category.name}</span>
            </button>;
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="botanical2-category-panel" aria-label="Menu categories">
      <h2 className="botanical2-category-title">Explore Our Menu</h2>
      <div className="botanical2-categories">
        {categories.map((category) => {
          const Icon = amberCategoryIcon(category.name);
          return <button key={category.id} type="button" className="botanical2-category" aria-pressed={selectedCategory === String(category.id)} onClick={() => onSelect(String(category.id))} title={category.name}>
            <Icon size={31} strokeWidth={1.6} aria-hidden="true" />
            <span>{category.name}</span>
          </button>;
        })}
      </div>
    </section>
  );
}

function FoodImage({ src, name }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="food-image-placeholder">
        <Utensils size={34} />
        <span>Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      className="food-image"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function orderExploreMenuCategories(categories) {
  const primary = [];
  const unavailable = [];

  for (const category of categories) {
    const ready = [];
    const deferred = [];
    for (const item of category.items) {
      if (item.availability === "AVAILABLE" || item.availability === "SOLD_OUT") {
        ready.push(item);
      } else {
        deferred.push(item);
      }
    }
    if (ready.length) {
      primary.push({ ...category, items: ready, displayKey: `${category.id}-primary` });
    }
    if (deferred.length) {
      unavailable.push({ ...category, items: deferred, displayKey: `${category.id}-unavailable` });
    }
  }

  return [...primary, ...unavailable];
}

const nextAvailabilityFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short",
  hour: "numeric", minute: "2-digit", hour12: true,
});

function nextAvailabilityLabel(item, menuStale, now = Date.now()) {
  if (menuStale || item.availability !== "TEMP_UNAVAILABLE" || !item.next_available_at) return "";
  const next = Date.parse(item.next_available_at);
  if (!Number.isFinite(next) || next <= now) return "";
  return `Available from ${nextAvailabilityFormatter.format(next)}`;
}

function VariantMenuCard({ unit, cart, menuStale }) {
  const [selectedId, setSelectedId] = useState(null);
  const item = unit.variants.find(v => String(v.id) === selectedId) || unit.variants.find(v => v.availability === "AVAILABLE") || unit.variants[0];
  return <MenuCard item={item} cart={cart} variantGroup={unit} onVariantChange={setSelectedId} menuStale={menuStale} />;
}

function MenuCard({ item, cart, variantGroup, onVariantChange, menuStale }) {
  const nextAvailability = nextAvailabilityLabel(item, menuStale);
  const pricing = item.pricing;

  const quantity = cart?.getQuantity(item.id) || 0;

  const cartOriginalPrice = Number(
    pricing?.original_price
  );

  const cartSellingPrice = Number(
    pricing?.selling_price
  );

  const canAddToCart =
    item.availability === "AVAILABLE" &&
    pricing?.original_price != null &&
    pricing?.selling_price != null &&
    pricing.original_price !== "" &&
    pricing.selling_price !== "" &&
    Number.isFinite(cartOriginalPrice) &&
    Number.isFinite(cartSellingPrice) &&
    cartOriginalPrice >= 0 &&
    cartSellingPrice >= 0 &&
    cartSellingPrice <= cartOriginalPrice;

  const originalPrice = Number(
    pricing?.original_price ?? item.price
  );

  const displayPrice = Number(
    pricing?.selling_price ?? item.price
  );

  const isBogo = pricing?.offer_source === "BOGO";
  const hasOffer =
    pricing?.has_offer === true &&
    displayPrice < originalPrice;

  const availabilityMap = {
    AVAILABLE: {
      label: "Available",
      color: "#15803d",
    },

    TEMP_UNAVAILABLE: {
      label: "Temporarily unavailable",
      color: "#b45309",
    },

    SOLD_OUT: {
      label: "Sold out",
      color: "#b91c1c",
    },
  };

  const availability =
    availabilityMap[item.availability] || {
      label: "Availability unknown",
      color: "#64748b",
    };

  return (
    <article className={`menu-card${(variantGroup?.availability || item.availability) !== "AVAILABLE" ? " is-unavailable" : ""}`}>
      <div className="food-image-wrap">
        <FoodImage
          key={item.image || "placeholder"}
          src={item.image}
          name={item.name}
        />

        <span
          className="veg-indicator"
          title={
            item.is_veg
              ? "Vegetarian"
              : "Non-vegetarian"
          }
          style={
            item.is_veg
              ? undefined
              : { borderColor: "#b91c1c" }
          }
        >
          <span
            style={
              item.is_veg
                ? undefined
                : { background: "#b91c1c" }
            }
          />
        </span>

        {item.is_popular && (
          <span className="popular-label">
            Popular
          </span>
        )}

        {(hasOffer || isBogo) && (
          <span className="offer-label">
            {isBogo ? "BUY 1 GET 1" : `${Number(pricing.discount_percent)}% OFF`}
          </span>
        )}
      </div>

      <div className="menu-card-content">
        <div className="food-name-row">
          <h3>{variantGroup?.name || item.name}</h3>
        </div>

        {variantGroup && <label style={{display:"block",margin:"8px 0",fontSize:13}}>
          Choose variant
          <select aria-label={`Choose ${variantGroup.name} variant`} style={{display:"block",width:"100%",padding:8,marginTop:4}} value={String(item.id)} onChange={e=>onVariantChange(e.target.value)}>
            {variantGroup.variants.map(v=><option key={v.id} value={String(v.id)}>{v.name} — {money(Number(v.pricing?.selling_price ?? v.price))} ({v.is_veg ? "Veg" : "Non-Veg"}{v.availability === "AVAILABLE" ? "" : v.availability === "SOLD_OUT" ? ", Sold out" : ", Unavailable"})</option>)}
          </select>
        </label>}
        <p className="food-description">
          {item.description ||
            "Freshly prepared and served with care."}
        </p>

        <div className="food-card-bottom">
          <div className="food-price">
            <strong>
              {money(displayPrice)}
            </strong>

            {hasOffer && (
              <del>
                {money(originalPrice)}
              </del>
            )}
          </div>
          {nextAvailability && (
            <span style={{ color: "#92400e", fontSize: "11px", fontWeight: 600, lineHeight: 1.4 }}>
              {nextAvailability}
            </span>
          )}
        </div>

        {cart && <div className="takeaway-cart-controls">
          {quantity > 0 ? (
            <div className="takeaway-quantity-control">
              <button
                type="button"
                aria-label={`Decrease ${item.name} quantity`}
                onClick={() =>
                  cart.updateQuantity(item.id, -1)
                }
              >
                −
              </button>

              <span aria-live="polite">
                {quantity}
              </span>

              <button
                type="button"
                aria-label={`Increase ${item.name} quantity`}
                disabled={
                  !canAddToCart ||
                  quantity >= cart.maxQuantity
                }
                onClick={() =>
                  cart.updateQuantity(item.id, 1)
                }
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="takeaway-add-button"
              aria-label={`Add ${item.name} to cart`}
              disabled={!canAddToCart}
              onClick={() => cart.addItem(item.id)}
            >
              {canAddToCart
                ? "ADD +"
                : "Unavailable"}
            </button>
          )}
        </div>}

        {(hasOffer || isBogo) && (
          <div
            style={{
              color: "#15803d",
              fontSize: "11px",
              lineHeight: 1.5,
              marginTop: "7px",
            }}
          >
            <strong>
              {isBogo ? "Select 2 quantities, pay for 1" : `Save ${money(pricing.savings_amount)}`}
            </strong>

            {pricing.offer_label && (
              <div>
                {pricing.offer_label}
              </div>
            )}
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            color: availability.color,
            fontSize: "11px",
            fontWeight: 600,
            marginTop: "10px",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "50%",
              background: availability.color,
              flexShrink: 0,
            }}
          />

          {availability.label}
        </div>
      </div>
    </article>
  );
}

function otherRestaurant(slug) {
  return slug === "amirtham" ? "meridian" : "amirtham";
}

function countCartQuantities(quantities) {
  return Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
}

function otherCartLines(quantities, categories) {
  const index = new Map(categories.flatMap(category => category.items || [])
    .map(item => [String(item.id), item]));
  return Object.entries(quantities).map(([id, quantity]) => ({
    id, quantity, item: index.get(id),
  }));
}

function useOtherRestaurantCart(slug) {
  const otherSlug = otherRestaurant(slug);
  const [quantities, setQuantities] = useState(() => readRestaurantCart(otherSlug));
  useCartDialogEffect(() => {
    const sync = () => setQuantities(readRestaurantCart(otherSlug));
    const onStorage = event => {
      if (event.key === null || event.key === `${otherSlug}_takeaway_cart_v1`) sync();
    };
    sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, [otherSlug]);
  return { slug: otherSlug, quantities, itemCount: countCartQuantities(quantities) };
}

function OtherRestaurantCart({ otherCart, busy, pending }) {
  const { restaurant, loading, error, refreshError } = useRestaurant(otherCart.slug);
  const name = otherCart.slug === "meridian" ? "Meridian" : "Amirtham";
  const lines = otherCartLines(otherCart.quantities, restaurant?.categories || EMPTY_CATEGORIES);
  return (
    <section className="cart-summary" aria-label={`${name} cart`}>
      <h3>{name} ({otherCart.itemCount} items)</h3>
      {loading ? <p className="cart-note" role="status">Loading saved selections...</p> : null}
      {error || refreshError ? <p className="cart-note" role="status">Menu details could not be refreshed. Review items on the restaurant page.</p> : null}
      {lines.map(({ id, quantity, item }) => (
        <div className="cart-total-row" key={id}>
          <span>{item?.name || (restaurant ? "Item no longer on menu" : `Saved item #${id}`)}
            {item && item.availability !== "AVAILABLE" ? " (Unavailable)" : ""}</span>
          <strong>× {quantity}</strong>
        </div>
      ))}
      <p className="cart-note">Separate restaurant order. Review availability, prices and checkout on {name}.</p>
      <button type="button" className="checkout-button" disabled={busy || Boolean(pending)}
        onClick={() => window.location.assign(`/${otherCart.slug}?cart=1`)}>
        Open {name} Cart <ArrowRight size={17} />
      </button>
      {pending ? <p className="cart-note">Resolve the current order request before switching carts.</p> : null}
    </section>
  );
}

function CartPanel({
  cart,
  otherCart,
  onClose,
  menuStale,
  cartPricing,
  restaurantName,
  order,
  showReceipt,
  onReceipt,
}) {
  const {
    pricing,
    pricingLoading,
    pricingError,
    pricingVerified,
    refreshPricing,
  } = cartPricing;

  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [cartConfirmation, setCartConfirmation] = useState(null);
  const confirmationFocusRef = useCartDialogRef(null);
  const confirmationScrollRef = useCartDialogRef(0);

  function cartSnapshot() {
    return JSON.stringify(cart.items.map(item => [String(item.id), item.quantity]).sort());
  }

  function requestCartConfirmation(action, item) {
    if (order.pending || order.busy || cartConfirmation) return;
    confirmationFocusRef.current = document.activeElement;
    confirmationScrollRef.current = cartDialogRef.current?.scrollTop || 0;
    setCartConfirmation({ action, id: item?.id, snapshot: cartSnapshot() });
  }

  function decreaseCartItem(item) {
    if (order.pending || order.busy || cartConfirmation) return;
    if (cart.itemCount === item.quantity && item.quantity === 1) requestCartConfirmation("decrease", item);
    else cart.updateQuantity(item.id, -1);
  }

  function removeCartItem(item) {
    if (order.pending || order.busy || cartConfirmation) return;
    if (cart.itemCount === item.quantity) requestCartConfirmation("remove", item);
    else cart.removeItem(item.id);
  }

  function clearRestaurantCart() {
    if (cart.items.length) requestCartConfirmation("clear");
  }

  function dismissCartConfirmation(restoreFocus = true) {
    setCartConfirmation(null);
    requestAnimationFrame(() => {
      const panel = cartDialogRef.current;
      if (!panel) return;
      const previous = confirmationFocusRef.current;
      const target = restoreFocus && previous?.isConnected && !previous.disabled
        ? previous : panel.querySelector(".cart-close-button");
      if (restoreFocus) panel.scrollTop = confirmationScrollRef.current;
      target?.focus({ preventScroll: true });
    });
  }

  function applyCartConfirmation() {
    if (!cartConfirmation || order.pending || order.busy || cartConfirmation.snapshot !== cartSnapshot()) {
      dismissCartConfirmation();
      return;
    }
    const { action, id } = cartConfirmation;
    if (action === "clear") cart.clearCart();
    else if (action === "decrease") cart.updateQuantity(id, -1);
    else if (action === "remove") cart.removeItem(id);
    dismissCartConfirmation(false);
  }
  const submit = async (customer) => { if (await order.submit(customer, pricing)) onReceipt(); };
  const recover = async () => { if (await order.recover()) onReceipt(); };
  const retry = async () => { if (await order.retry()) onReceipt(); };

  const canContinueToCheckout = Boolean(
    cart.canCheckout &&
    !menuStale &&
    pricingVerified &&
    !pricingLoading &&
    !pricingError
  );

  const serverItems = new Map(
    (pricing?.items || []).map((item) => [
      String(item.menu_item_id),
      item,
    ])
  );
  const cartDialogRef = useCartDialogRef(null);

  useCartDialogEffect(() => {
    if (!cartConfirmation) return;
    const frame = requestAnimationFrame(() => {
      const panel = cartDialogRef.current;
      if (!panel) return;
      panel.scrollTop = 0;
      panel.querySelector(".cart-confirm-cancel")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [cartConfirmation]);

  useCartDialogEffect(() => {
    const panel = cartDialogRef.current;

    if (!panel) return;

    const frame = requestAnimationFrame(() => {
      panel.scrollTop = 0;

      const target = checkoutOpen && !showReceipt
        ? panel.querySelector(".checkout-back-button")
        : panel.querySelector(".cart-close-button");

      target?.focus({
        preventScroll: true,
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [checkoutOpen, showReceipt]);

  const closeHandlerRef = useCartDialogRef(onClose);

  useCartDialogEffect(() => {
    closeHandlerRef.current = onClose;
  }, [onClose]);

  useCartDialogEffect(() => {
    const panel = cartDialogRef.current;

    if (!panel) return;

    const root = document.getElementById("root");

    const previousFocus = document.activeElement;

    const focusableSelector =
      'button:not([disabled]):not([tabindex="-1"]), ' +
      'a[href]:not([tabindex="-1"]), ' +
      'input:not([disabled]):not([tabindex="-1"]), ' +
      'select:not([disabled]):not([tabindex="-1"]), ' +
      'textarea:not([disabled]):not([tabindex="-1"]), ' +
      '[tabindex="0"]';

    const getFocusable = () =>
      Array.from(
        panel.querySelectorAll(focusableSelector)
      ).filter(
        (element) =>
          element.getClientRects().length > 0 && !element.closest("[inert]")
      );

    const backgroundElements = root
      ? Array.from(root.children)
          .filter(
            (element) =>
              element !== panel &&
              !element.contains(panel) &&
              !element.classList.contains(
                "cart-backdrop"
              )
          )
          .map((element) => ({
            element,
            previousInert: element.inert,
          }))
      : [];

    backgroundElements.forEach(
      ({ element }) => {
        element.inert = true;
      }
    );

    const closeButton = panel.querySelector(
      ".cart-close-button"
    );

    if (closeButton) {
      closeButton.focus({
        preventScroll: true,
      });
    } else {
      panel.focus({
        preventScroll: true,
      });
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();

        const cancelConfirmation = panel.querySelector(".cart-confirm-cancel");
        if (cancelConfirmation) cancelConfirmation.click();
        else closeHandlerRef.current();

        return;
      }

      if (event.key !== "Tab") return;

      const focusable = getFocusable();

      if (focusable.length === 0) {
        event.preventDefault();

        panel.focus();

        return;
      }

      const first = focusable[0];

      const last =
        focusable[focusable.length - 1];

      const current = document.activeElement;

      if (!focusable.includes(current)) {
        event.preventDefault();

        if (event.shiftKey) {
          last.focus();
        } else {
          first.focus();
        }

        return;
      }

      if (
        event.shiftKey &&
        current === first
      ) {
        event.preventDefault();

        last.focus();
      } else if (
        !event.shiftKey &&
        current === last
      ) {
        event.preventDefault();

        first.focus();
      }
    }

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      backgroundElements.forEach(
        ({ element, previousInert }) => {
          element.inert = previousInert;
        }
      );

      requestAnimationFrame(() => {
        if (
          document.querySelector(".cart-panel")
        ) {
          return;
        }

        const cartButton =
          document.querySelector(".cart-bar");

        const trackerButton = document.querySelector(".floating-order-tracker");
        const fallbackButton =
          document.querySelector(
            ".takeaway-add-button:not([disabled])"
          );

        const target =
          previousFocus?.isConnected &&
          previousFocus !== document.body
            ? previousFocus
            : (previousFocus?.classList.contains("floating-order-tracker") ? trackerButton : cartButton) || trackerButton || cartButton || fallbackButton;

        target?.focus({
          preventScroll: true,
        });
      });
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="cart-backdrop"
        aria-label="Close cart"
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => cartConfirmation ? dismissCartConfirmation() : onClose()}
      />

      <section
        ref={cartDialogRef}
        className="cart-panel"
        role="dialog"
        aria-modal="true"
        aria-label={
          showReceipt ? "My orders" : checkoutOpen
            ? "Takeaway checkout"
            : "Your shopping cart"
        }
        tabIndex={-1}
      >
        {cartConfirmation && (
          <div className="cart-confirm-shell">
            <div className="cart-confirm-card" role="alertdialog" aria-modal="true"
              aria-labelledby="cart-confirm-title" aria-describedby="cart-confirm-description">
              <span className="cart-confirm-icon"><CartRemoveIcon size={25} aria-hidden="true" /></span>
              <h3 id="cart-confirm-title">{cartConfirmation.action === "clear" ? "Clear your cart?" : "Remove the last item?"}</h3>
              <p id="cart-confirm-description">{cartConfirmation.action === "clear"
                ? `Remove all items from your ${restaurantName} cart?`
                : `Remove the last item from your ${restaurantName} cart?`} Your other restaurant cart will stay unchanged.</p>
              <div className="cart-confirm-actions">
                <button type="button" className="cart-confirm-cancel" onClick={() => dismissCartConfirmation()}>Keep items</button>
                <button type="button" className="cart-confirm-accept" disabled={Boolean(order.pending || order.busy)} onClick={applyCartConfirmation}>
                  {cartConfirmation.action === "clear" ? "Clear cart" : "Remove item"}
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="cart-confirm-content" inert={Boolean(cartConfirmation)}>
        <div className="cart-panel-header">
          <div>
            <span className="cart-panel-kicker">
              {showReceipt ? "Takeaway updates" : checkoutOpen
                ? "Almost there"
                : "Your selection"}
            </span>

            <h3>
              {showReceipt ? "Order Tracker" : checkoutOpen
                ? "Checkout"
                : `Your Cart (${cart.itemCount + otherCart.itemCount})`}
            </h3>
          </div>

          <button
            type="button"
            className="cart-close-button"
            aria-label="Close cart"
            onClick={onClose}
          >
            <CartCloseIcon size={22} />
          </button>
        </div>

        {!checkoutOpen && !showReceipt && otherCart.itemCount > 0 && (
          <OtherRestaurantCart otherCart={otherCart} busy={order.busy} pending={order.pending} />
        )}
        {!checkoutOpen && !showReceipt && otherCart.itemCount > 0 && (
          <div className="cart-summary"><h3>{restaurantName} ({cart.itemCount} items)</h3></div>
        )}
        {order.pending && !showReceipt && <div className="cart-warning" role="status">
          <p>Previous order request is unresolved. Do not place a duplicate order.</p>
          <button type="button" disabled={order.busy} onClick={recover}>Check previous order</button>{" "}
          {order.canRetry && <button type="button" disabled={order.busy} onClick={retry}>Retry same request</button>}
          {order.error && <p>{order.error}</p>}
        </div>}
        {showReceipt ? (
          <OrderReceipt receipts={order.receipts} onUpdate={order.updateTracking} storageFailed={order.trackingStorageFailed} onContinue={onClose} />
        ) : checkoutOpen ? (
          <CheckoutForm
            restaurantName={restaurantName}
            submitting={order.busy}
            submissionError={order.error}
            onSubmit={submit}
            pricing={pricing}
            pricingVerified={
              pricingVerified &&
              cart.canCheckout &&
              !menuStale
            }
            pricingLoading={pricingLoading}
            pricingError={
              menuStale
                ? "Menu information is outdated. Return to cart and refresh the menu."
                : cart.hasUnavailableItems
                  ? "Some items are unavailable. Return to cart to update your selection."
                  : pricingError
            }
            onBack={() => setCheckoutOpen(false)}
          />
        ) : cart.items.length === 0 ? (
          <div className="empty-cart">
            <CartBagIcon size={38} />

            <h3>{otherCart.itemCount > 0 ? `${restaurantName} cart is empty` : "Your cart is empty"}</h3>

            <p>
              Add your favourite dishes to get started.
            </p>

            <button
              type="button"
              className="primary-button"
              onClick={onClose}
            >
              Explore Menu
            </button>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {cart.items.map((item) => (
                <article
                  className="cart-item"
                  key={item.id}
                >
                  <div className="cart-item-main">
                    <div className="cart-item-info">
                      <strong>
                        {item.name}
                      </strong>

                      {item.available ? (
                        <>
                          <span>
                            {money(
                              serverItems.get(
                                String(item.id)
                              )?.unit_price ?? item.price
                            )} each
                          </span>

                          {Number(
                            serverItems.get(
                              String(item.id)
                            )?.original_unit_price ??
                              item.originalPrice
                          ) > Number(
                            serverItems.get(
                              String(item.id)
                            )?.unit_price ?? item.price
                          ) && (
                            <del>
                              {money(
                                serverItems.get(
                                  String(item.id)
                                )?.original_unit_price ??
                                  item.originalPrice
                              )}
                            </del>
                          )}

                          {(serverItems.get(
                            String(item.id)
                          )?.offer_label ??
                            item.offerLabel) && (
                            <small className="cart-offer-label">
                              {serverItems.get(
                                String(item.id)
                              )?.offer_label ??
                                item.offerLabel}
                            </small>
                          )}
                          {(serverItems.get(String(item.id))?.free_quantity ?? item.freeQuantity) > 0 && (
                            <small className="cart-offer-label">
                              {serverItems.get(String(item.id))?.free_quantity ?? item.freeQuantity} free
                            </small>
                          )}
                        </>
                      ) : (
                        <small className="cart-unavailable">
                          Currently unavailable
                        </small>
                      )}
                    </div>

                    <button
                      type="button"
                      className="cart-remove-button"
                      aria-label={`Remove ${item.name}`}
                      disabled={Boolean(order.pending)}
                      onClick={() => removeCartItem(item)}
                    >
                      <CartRemoveIcon size={17} />
                    </button>
                  </div>

                  <div className="cart-item-bottom">
                    <div className="takeaway-quantity-control">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.name}`}
                        disabled={Boolean(order.pending)}
                        onClick={() => decreaseCartItem(item)}
                      >
                        -
                      </button>

                      <span>
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        aria-label={`Increase ${item.name}`}
                        disabled={
                          Boolean(order.pending) || !item.available ||
                          item.quantity >=
                            cart.maxQuantity
                        }
                        onClick={() =>
                          cart.updateQuantity(
                            item.id,
                            1
                          )
                        }
                      >
                        +
                      </button>
                    </div>

                    <strong className="cart-line-total">
                      {item.available
                        ? money(
                            serverItems.get(
                              String(item.id)
                            )?.line_total ??
                              item.sellingLinePaise / 100
                          )
                        : "Unavailable"}
                    </strong>
                  </div>
                </article>
              ))}
            </div>

            <div className="cart-summary">
              <h3>Bill Summary</h3>

              <div
                aria-live="polite"
                aria-busy={pricingLoading}
              >
                {pricingLoading && (
                  <p className="cart-note">
                    Verifying latest prices and GST...
                  </p>
                )}

                {pricingError && (
                  <div
                    className="cart-warning"
                    role="alert"
                  >
                    <p>{pricingError}</p>

                    <button
                      type="button"
                      className="cart-clear-button"
                      onClick={refreshPricing}
                    >
                      Retry Calculation
                    </button>
                  </div>
                )}

                <div className="cart-total-row">
                  <span>Original subtotal</span>

                  <strong>
                    {money(
                      pricing?.original_subtotal ??
                        cart.originalSubtotal
                    )}
                  </strong>
                </div>

                {Number(
                  pricing?.discount_amount ??
                    cart.savings
                ) > 0 && (
                  <div className="cart-total-row cart-savings">
                    <span>Offer savings</span>

                    <strong>
                      - {money(
                        pricing?.discount_amount ??
                          cart.savings
                      )}
                    </strong>
                  </div>
                )}

                <div className="cart-total-row">
                  <span>
                    {pricingVerified
                      ? "Discounted subtotal"
                      : "Estimated subtotal"}
                  </span>

                  <strong>
                    {money(
                      pricing?.discounted_subtotal ??
                        cart.subtotal
                    )}
                  </strong>
                </div>

                {pricingVerified ? (
                  <>
                    <div className="cart-total-row">
                      <span>
                        GST ({Number(
                          pricing.gst_percent
                        )}%)
                      </span>

                      <strong>
                        {money(pricing.gst_amount)}
                      </strong>
                    </div>

                    <div className="cart-total-row cart-final-total">
                      <strong>Total Payable</strong>

                      <strong>
                        {money(pricing.total)}
                      </strong>
                    </div>

                    <p
                      className="cart-note"
                      style={{ color: "#15803d" }}
                    >
                      Prices verified by restaurant.
                    </p>

                    <p className="cart-note">
                      Payment at restaurant counter.
                      No online payment required.
                    </p>
                  </>
                ) : (
                  <p className="cart-note">
                    Final payable amount is pending
                    server verification.
                  </p>
                )}
              </div>

              {cart.hasUnavailableItems && (
                <p
                  className="cart-warning"
                  role="alert"
                >
                  Please remove unavailable items
                  before continuing.
                </p>
              )}

              {menuStale && (
                <p
                  className="cart-warning"
                  role="status"
                >
                  Menu information may be outdated.
                  Please refresh the menu.
                </p>
              )}

              <button
                type="button"
                className="checkout-button"
                disabled={!canContinueToCheckout}
                onClick={() => {
                  if (canContinueToCheckout) {
                    setCheckoutOpen(true);
                  }
                }}
              >
                Continue to Checkout
                <ArrowRight size={18} />
              </button>

              {!canContinueToCheckout && (
                <p className="cart-note">
                  {pricingLoading
                    ? "Verifying your order amount..."
                    : "Resolve cart or pricing issues before continuing."}
                </p>
              )}

              <button
                type="button"
                className="cart-clear-button"
                disabled={Boolean(order.pending)}
                onClick={clearRestaurantCart}
              >
                Clear Cart
              </button>
            </div>
          </>
        )}
        </div>
      </section>
    </>
  );
}

function CartBar({ cart, otherCart, onClick }) {
  const totalCount = cart.itemCount + otherCart.itemCount;
  if (totalCount === 0) {
    return null;
  }

  return (
    <button
      type="button"
      className="cart-bar"
      onClick={onClick}
    >
      <span className="cart-bar-icon">
        <CartIcon size={27} />

        <span className="cart-count">
          {totalCount}
        </span>
      </span>

      <span className="cart-bar-summary">
        <small>
          {totalCount}{" "}
          {totalCount === 1 ? "item" : "items"}
        </small>

        <strong>
          {otherCart.itemCount > 0 ? (cart.itemCount > 0 ? "Separate carts" : "Other restaurant") : money(cart.subtotal)}
        </strong>
      </span>

      <span className="cart-view-button">
        View Cart
        <ArrowRight size={17} />
      </span>
    </button>
  );
}

function Footer({ restaurant }) {
  const isMeridian = restaurant.slug === "meridian";
  const name = isMeridian ? "Meridian" : "Amirtham";
  const diningUrl = `https://ramyashotels.com/${isMeridian ? "meridian" : "amirtham"}-restaurant/`;
  const address = "13-D/2, Williams Road, Cantonment, Tiruchirappalli – 620001, Tamil Nadu";
  const mapsUrl = "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(`${name} Restaurant, Ramyas Hotels, ${address}`);

  return (
    <footer className="site-footer ramyas-restaurant-footer" data-restaurant={restaurant.slug}>
      <div className="footer-main">
        <div className="footer-detail">
          <MapPin size={23} aria-hidden="true" />
          <div>
            <strong>Our Location</strong>
            <span>{name} Restaurant · Ramyas Hotels</span>
            <span>{address}</span>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer">Get Directions</a>
          </div>
        </div>
        <div className="footer-detail">
          <Headset size={23} aria-hidden="true" />
          <div>
            <strong>Contact &amp; Reservations</strong>
            <span>Ramyas Hotels – main contact</span>
            <a href="tel:+914314000400">+91 431 400 0400</a>
            <a href="tel:+919842480280">+91 98424 80280</a>
            <a href="mailto:reservation@ramyas.com">reservation@ramyas.com</a>
          </div>
        </div>
        <div className="footer-detail">
          <Utensils size={23} aria-hidden="true" />
          <div>
            <strong>{isMeridian ? "Multi-Cuisine Dining" : "Pure Veg Dining"}</strong>
            <span>{isMeridian
              ? "Discover delicious vegetarian and non-vegetarian favourites at Ramyas Hotels."
              : "Enjoy authentic vegetarian favourites and traditional thali meals at Ramyas Hotels."}</span>
            <span>Contact our team for restaurant timings.</span>
            <a href={diningUrl} target="_blank" rel="noopener noreferrer">About {name}</a>
            <a href="https://ramyashotels.com/" target="_blank" rel="noopener noreferrer">Visit Ramyas Hotels</a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} {name} · Ramyas Hotels Pvt. Ltd.</span>
        <div>
          {restaurant.terms_url && <a href={restaurant.terms_url}>Terms</a>}
          {restaurant.privacy_url && <a href={restaurant.privacy_url}>Privacy</a>}
        </div>
      </div>
    </footer>
  );
}

// Observe the actual responsive hero image, not a second download.
function waitForHeroImage(image, onReady) {
  let active = true;
  let decoding = false;
  let timer;
  function cleanup() {
    window.clearTimeout(timer);
    image?.removeEventListener("load", loaded);
    image?.removeEventListener("error", finish);
  }
  function finish() {
    if (!active) return;
    active = false;
    cleanup();
    onReady();
  }
  function loaded() {
    if (!active || decoding) return;
    decoding = true;
    if (typeof image.decode === "function") {
      try { image.decode().then(finish, finish); }
      catch { finish(); }
    } else finish();
  }
  if (!image) { finish(); return cleanup; }
  // Fail open on a broken/very slow photo; never hold ordering indefinitely.
  timer = window.setTimeout(finish, 8000);
  image.addEventListener("load", loaded);
  image.addEventListener("error", finish);
  if (image.complete && image.naturalWidth > 0) loaded();
  else if (image.complete && image.currentSrc) finish();
  return () => { active = false; cleanup(); };
}

function App({ restaurantSlug = "amirtham" }) {
  const orderingEnabled = ["amirtham", "meridian"].includes(restaurantSlug);
  const {
    restaurant: liveRestaurant,
    loading,
    error,
    refreshing,
    refreshError,
    lastUpdated,
    refresh,
  } = useRestaurant(restaurantSlug);

  const restaurant = liveRestaurant;
  const heroGateRef = useCartDialogRef(null);
  const [readyHeroSlug, setReadyHeroSlug] = useState(null);
  const heroPending = orderingEnabled && !loading && !error && Boolean(restaurant) && readyHeroSlug !== restaurantSlug;
  useLayoutEffect(() => {
    if (!heroPending) return;
    const image = heroGateRef.current?.querySelector("img.botanical2-photo, img.amber4-photo");
    return waitForHeroImage(image, () => setReadyHeroSlug(restaurantSlug));
  }, [heroPending, restaurantSlug]);


  const [activeCategory, setActiveCategory] = useState("all");
  const [activeGroup, setActiveGroup] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuFilter, setMenuFilter] = useState("all");


  const categories = restaurant?.categories || EMPTY_CATEGORIES;

  const groupNav = useMemo(() => menuGroupNavigation(categories, restaurant?.menuGroups, activeGroup), [categories, restaurant?.menuGroups, activeGroup]);
  const groupCategories = groupNav.categories;

  const selectedCategory =
    activeCategory === "all" ||
    groupCategories.some(
      (category) => String(category.id) === activeCategory
    )
      ? activeCategory
      : "all";

  const allItems = useMemo(
    () =>
      categories.flatMap((category) =>
        (category.items || []).map((item) => ({
          ...item,
          categoryName: category.name,
        }))
      ),
    [categories]
  );

  const cart = useCart(allItems, orderingEnabled, restaurantSlug);
  const otherCart = useOtherRestaurantCart(restaurantSlug);

  const [showCart, setShowCart] = useState(() => new URLSearchParams(window.location.search).get("cart") === "1");
  const [showReceipt, setShowReceipt] = useState(false);
  useCartDialogEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("cart") === "1") {
      url.searchParams.delete("cart");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);

  const cartPricing = useCartPricing(
    cart,
    {
      restaurantSlug,
      enabled: orderingEnabled && showCart && !showReceipt && Boolean(liveRestaurant),

      menuVersion: lastUpdated || "",

      menuStale: Boolean(refreshError),
    }
  );

  const order = useOrderSubmission(restaurantSlug, cart, cartPricing.refreshPricing, refresh);
  const activeOrderCount = order.receipts.filter(receipt => !isFinishedOrder(receipt)).length;

  const visibleCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const variantNames = variantNameLookup(restaurant?.variantGroups);

    const selected = groupCategories.filter(
      (category) =>
        selectedCategory === "all" ||
        String(category.id) === selectedCategory
    );

    return selected
      .map((category) => ({
        ...category,

        items: (category.items || []).filter((item) => {
          if (query) {
            const searchableText = [
              item.name,
              item.description,
              category.name,
              variantNames.get(String(item.id)),
            ]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            if (!searchableText.includes(query)) return false;
          }

          if (menuFilter === "offers") {
            return item.pricing?.has_offer === true;
          }

          if (menuFilter === "available") {
            return item.availability === "AVAILABLE";
          }

          return true;
        }),
      }))
      .filter(
        (category) => category.items.length > 0
      );
  }, [
    groupCategories,
    selectedCategory,
    searchQuery,
    menuFilter,
    restaurant?.variantGroups,
  ]);

  // Reuse derived display units across unrelated cart/dialog/status renders.
  const displayCategories = useMemo(
    () => orderExploreMenuCategories(visibleCategories.map(category => ({
      ...category,
      items: menuVariantCards(category.items, restaurant?.variantGroups),
    }))),
    [visibleCategories, restaurant?.variantGroups]
  );

  const visibleItemCount = visibleCategories.reduce(
    (total, category) =>
      total + category.items.length,
    0
  );



  if (orderingEnabled && loading) {
    return (<div className="ramyas-ring-loader" data-restaurant={restaurantSlug} role="status" aria-label="Loading restaurant menu"><div className="ramyas-ring-center" aria-hidden="true"><span className="ramyas-ring-orbit"></span><div className="ramyas-ring-wordmark"><span className="ramyas-ring-name-amirtham">Amirtham</span><span className="ramyas-ring-name-meridian">Meridian</span><span className="ramyas-ring-sub">Ramyas Hotels</span></div></div></div>);
  }

  if (orderingEnabled && (error || !restaurant)) {
    return (
      <>
        <Header restaurant={{ slug: restaurantSlug, name: restaurantSlug === "meridian" ? "Meridian" : "Amirtham" }} />
      <div className="page-state error-state">
        <AlertCircle size={40} />
        <h2>Unable to load the menu</h2>
        <p>
          {error || "Please check your connection and try again."}
        </p>

        <button
          className="primary-button"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </div>
      </>
    );
  }

  return (
    <>
      {heroPending && (<div className="ramyas-ring-loader ramyas-hero-gate" data-restaurant={restaurantSlug} role="status" aria-label="Loading restaurant photograph"><div className="ramyas-ring-center" aria-hidden="true"><span className="ramyas-ring-orbit"></span><div className="ramyas-ring-wordmark"><span className="ramyas-ring-name-amirtham">Amirtham</span><span className="ramyas-ring-name-meridian">Meridian</span><span className="ramyas-ring-sub">Ramyas Hotels</span></div></div></div>)}

      {refreshError && (
        <div
          className="customer-sync-warning"
          role="status"
        >
          <AlertCircle size={18} />

          <span>{refreshError}</span>

          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
          >
            Retry
          </button>
        </div>
      )}

      

      <main ref={heroGateRef} data-restaurant={restaurantSlug}>
        <Hero restaurant={restaurant}>
          {categories.length > 0 && (
            <CategoryStrip categories={categories} amirtham={restaurantSlug === "amirtham"} selectedCategory={selectedCategory}
              onSelect={(id) => {
                setActiveGroup(null);
                setActiveCategory(id);
                document.getElementById("menu")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
              }} />
          )}
        </Hero>

        {order.pending && <div className="customer-sync-warning" role="status">
          <span>Previous order requires verification.</span>
          <button type="button" onClick={() => { setShowReceipt(false); setShowCart(true); }}>Check previous order</button>
        </div>}



        <section className="menu-section" id="menu">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                Discover our food
              </span>
              <h2>Explore Our Menu</h2>
              <p>
                Freshly prepared favourites, made just for you.
              </p>
            </div>

            <span className="menu-count">
              {visibleItemCount} items
            </span>
          </div>

          {categories.length > 0 ? (
            <>
              <div className="customer-menu-tools">
                <div className="customer-menu-search">
                  <Search size={19} />

                  <input
                    type="search"
                    aria-label="Search menu"
                    placeholder="Search your favourite dish..."
                    value={searchQuery}
                    onChange={(event) =>
                      setSearchQuery(event.target.value)
                    }
                  />

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div
                  className="customer-menu-filters"
                  aria-label="Filter menu items"
                >
                  {[
                    ["all", "All Items"],
                    ["offers", "Special Offers"],
                    ["available", "Available Now"],
                  ].map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={menuFilter === value}
                      className={
                        menuFilter === value
                          ? "customer-filter active"
                          : "customer-filter"
                      }
                      onClick={() => setMenuFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="customer-sync-status">
                  <span>
                    {refreshing
                      ? "Updating menu..."
                      : lastUpdated
                        ? `Updated at ${new Date(
                            lastUpdated
                          ).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Kolkata",
                          })} IST`
                        : "Menu updates automatically"}
                  </span>

                  <button
                    type="button"
                    onClick={refresh}
                    disabled={refreshing}
                    aria-label="Refresh menu"
                  >
                    <RefreshCw
                      size={15}
                      className={
                        refreshing
                          ? "customer-refresh-spinning"
                          : ""
                      }
                    />

                    Refresh
                  </button>
                </div>
              </div>

              {groupNav.active.length > 0 && (
                <div className="category-tabs" aria-label="Menu groups">
                  <button type="button" className={`category-tab ${groupNav.selected === null ? "active" : ""}`} onClick={() => { setActiveGroup(null); setActiveCategory("all"); }}>All menus</button>
                  {groupNav.active.map(group => (
                    <button type="button" key={group.name} className={`category-tab ${groupNav.selected === group.name ? "active" : ""}`} onClick={() => { setActiveGroup(group.name); setActiveCategory("all"); }}>{group.name}</button>
                  ))}
                </div>
              )}
              <div className="category-tabs" aria-label="Food categories">
                <button
                  className={`category-tab ${
                    selectedCategory === "all" ? "active" : ""
                  }`}
                  onClick={() => setActiveCategory("all")}
                >
                  All items
                </button>

                {groupCategories.map((category) => (
                  <button
                    key={category.id}
                    className={`category-tab ${
                      selectedCategory === String(category.id)
                        ? "active"
                        : ""
                    }`}
                    onClick={() =>
                      setActiveCategory(String(category.id))
                    }
                  >
                    {category.name}
                  </button>
                ))}
              </div>

              {visibleItemCount === 0 && (
                <div className="empty-menu">
                  <Search size={32} />

                  <h3>No matching dishes</h3>

                  <p>
                    Try another search or change your filters.
                  </p>

                  <button
                    type="button"
                    className="customer-reset-filters"
                    onClick={() => {
                      setSearchQuery("");
                      setMenuFilter("all");
                      setActiveGroup(null);
                      setActiveCategory("all");
                    }}
                  >
                    Show All Menu Items
                  </button>
                </div>
              )}

              {displayCategories.map((category) => (
                <section className="menu-category" key={category.displayKey}>
                  <div className="category-heading">
                    <h3>{category.name}</h3>
                    <span>
                      {category.items?.reduce((n, item) => n + (item.variants?.length || 1), 0) || 0} items
                    </span>
                  </div>

                  {category.items?.length ? (
                    <div className="menu-grid">
                      {category.items.map((item) => item.variants ? (
                        <VariantMenuCard key={item.id} unit={item} cart={orderingEnabled && !order.pending ? cart : null} menuStale={Boolean(refreshError)} />
                      ) : (
                        <MenuCard key={item.id} item={item} cart={orderingEnabled && !order.pending ? cart : null} menuStale={Boolean(refreshError)} />
                      ))}
                    </div>
                  ) : (
                    <p className="empty-category">
                      No items available in this category right now.
                    </p>
                  )}
                </section>
              ))}
            </>
          ) : (
            <div className="empty-menu">
              <Utensils size={36} />
              <h3>Our menu is being prepared</h3>
              <p>
                Food items will appear here once they are added
                by the restaurant.
              </p>
            </div>
          )}
        </section>
      </main>

      <Footer restaurant={restaurant} />

      {orderingEnabled && !showCart && order.receipts.length > 0 && (
        <button type="button" className={`floating-order-tracker${cart.itemCount + otherCart.itemCount > 0 ? " above-cart" : ""}`}
          aria-label={`Track orders (${activeOrderCount} active)`}
          onClick={() => { setShowReceipt(true); setShowCart(true); }}>
          <span className="floating-tracker-icon"><Headset size={24} aria-hidden="true" />
            <span className="floating-tracker-count" aria-hidden="true">{activeOrderCount}</span>
          </span>
          <span className="floating-tracker-label">Track orders</span>
        </button>
      )}
      {orderingEnabled && !showCart && (
        <CartBar
          cart={cart}
          otherCart={otherCart}
          onClick={() => { setShowReceipt(false); setShowCart(true); }}
        />
      )}

      {orderingEnabled && showCart && (
        <CartPanel
          cart={cart}
          otherCart={otherCart}
          cartPricing={cartPricing}
          menuStale={Boolean(refreshError)}
          restaurantName={restaurant.name}
          order={order}
          showReceipt={showReceipt}
          onReceipt={() => setShowReceipt(true)}
          onClose={() => { if (!order.busy) { setShowCart(false); setShowReceipt(false); } }}
        />
      )}

      
    </>
  );
}

export default App;
