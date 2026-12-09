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
import useOrderSubmission from "./features/cart/hooks/useOrderSubmission";

import { useMemo, useState } from "react";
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
  LoaderCircle,
  Headset,
} from "lucide-react";

import useRestaurant from "./features/restaurant/hooks/useRestaurant";

import amirthamOfficialLogo from "./assets/ramyas-official/amirtham-official.webp";
import meridianOfficialLogo from "./assets/ramyas-official/meridian-official.webp";
import amirthamDiningHero from "./assets/amirtham-dining-hero.webp";
import meridianDiningHero from "./assets/meridian-dining-hero.webp";
import amirthamMobileHero from "./assets/amirtham-mobile-hero.webp";
import meridianMobileHero from "./assets/meridian-mobile-hero.webp";
import "./App.css";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const money = (value) => currencyFormatter.format(Number(value || 0));
const EMPTY_CATEGORIES = [];

function Header({ restaurant }) {
  const address = restaurant.address || "Trichy";

  return (
    <header className="site-header" data-restaurant={restaurant.slug}>
      <div className="header-inner">
        <a href="#home" className="brand" aria-label={`${restaurant.name} home`}>
          <img
            src={restaurant.slug === "meridian" ? meridianOfficialLogo : amirthamOfficialLogo}
            alt={restaurant.name}
            className="brand-logo"
          />
        </a>

        <nav className="ramyas-brand-nav" aria-label="Choose restaurant">
          <div className="ramyas-brand-links">
            <a href="/amirtham" aria-current={restaurant.slug === "amirtham" ? "page" : undefined}>Amirtham</a>
            <a href="/meridian" aria-current={restaurant.slug === "meridian" ? "page" : undefined}>Meridian</a>
          </div>
        </nav>

        <div className="header-right">
          {restaurant.slug === "amirtham" && (
            <span className="veg-pill"><span />Pure Veg</span>
          )}

          {restaurant.slug === "meridian" && (
            <span className="veg-pill" style={{
              background: "#fce8e6",
              color: "#b91c1c"
            }}>
              <span style={{background: "#b91c1c"}} />
              Veg &amp; Non-Veg
            </span>
          )}

          <span className="location-pill">
            <MapPin size={17} />
            <span>{address.split(",")[0]}</span>
            <ChevronDown size={15} />
          </span>
        </div>
      </div>
    </header>
  );
}

function Hero({ restaurant }) {
  const meridian = restaurant.slug === "meridian";
  const hero = meridian
    ? { image: meridianDiningHero, eyebrow: "MERIDIAN • MULTI-CUISINE", title: "A world of flavour.", accent: "A table of joy.", description: "Discover delicious favourites from across cuisines, freshly prepared for every craving." }
    : { image: amirthamDiningHero, eyebrow: "AMIRTHAM • PURE VEGETARIAN", title: "Pure flavours.", accent: "Happy hearts.", description: "Freshly prepared vegetarian favourites, made to brighten your day." };

  return (
    <section className="hero-section has-image dining-hero" data-hero-restaurant={restaurant.slug} id="home">
      <picture style={{ display: "contents" }}>
        <source media="(max-width: 700px)" srcSet={meridian ? meridianMobileHero : amirthamMobileHero} type="image/webp" />
        <img className="dining-hero-photo" src={hero.image} alt="" width="902" height="380" fetchPriority="high" loading="eager" />
      </picture>
      <div className="hero-overlay" aria-hidden="true" />
      <div className="hero-content">
        {restaurant.promotion?.active && (
          <div className="hero-offer">
            <strong>
              {restaurant.promotion.type === "FIXED"
                ? money(restaurant.promotion.value)
                : `${Number(
                    restaurant.promotion.value
                  )}%`}
            </strong>
            <span>SELECTED ITEMS</span>
            <span>SPECIAL OFFER</span>
          </div>
        )}

        <span className="eyebrow">
          {meridian ? <Utensils size={15} /> : <Leaf size={15} />}
          {hero.eyebrow}
        </span>
        <h1>{hero.title}<span className="dining-hero-accent">{hero.accent}</span></h1>
        <p>{hero.description}</p>
        <a href="#menu" className="primary-button">
          Explore Our Menu
          <ArrowRight size={19} />
        </a>
      </div>
    </section>
  );
}

function CategoryStrip({ categories, onSelect }) {
  const categoryIcons = [
    "🥗",
    "🍛",
    "🍚",
    "🥤",
    "🍮",
    "🍽️",
  ];

  return (
    <section className="category-strip-section">
      <div className="category-strip">
        {categories.map((category, index) => {
          const image = category.items?.find(
            (item) => item.image
          )?.image;

          return (
            <button
              className="category-tile"
              key={category.id}
              onClick={() => onSelect(String(category.id))}
            >
              <span className="category-image">
                {image ? (
                  <img src={image} alt={category.name} loading="lazy" decoding="async" />
                ) : (
                  <span className="category-emoji">
                    {categoryIcons[index % categoryIcons.length]}
                  </span>
                )}
              </span>

              <strong>{category.name}</strong>
            </button>
          );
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

function VariantMenuCard({ unit, cart }) {
  const [selectedId, setSelectedId] = useState(null);
  const item = unit.variants.find(v => String(v.id) === selectedId) || unit.variants.find(v => v.availability === "AVAILABLE") || unit.variants[0];
  return <MenuCard item={item} cart={cart} variantGroup={unit} onVariantChange={setSelectedId} />;
}

function MenuCard({ item, cart, variantGroup, onVariantChange }) {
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
    const panel = cartDialogRef.current;

    if (!panel) return;

    const frame = requestAnimationFrame(() => {
      panel.scrollTop = 0;

      const target = checkoutOpen
        ? panel.querySelector(".checkout-back-button")
        : panel.querySelector(".cart-close-button");

      target?.focus({
        preventScroll: true,
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [checkoutOpen]);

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
          element.getClientRects().length > 0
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

        closeHandlerRef.current();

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

        const fallbackButton =
          document.querySelector(
            ".takeaway-add-button:not([disabled])"
          );

        const target =
          previousFocus?.isConnected &&
          previousFocus !== document.body
            ? previousFocus
            : cartButton || fallbackButton;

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
        onClick={onClose}
      />

      <section
        ref={cartDialogRef}
        className="cart-panel"
        role="dialog"
        aria-modal="true"
        aria-label={
          checkoutOpen
            ? "Takeaway checkout"
            : "Your shopping cart"
        }
        tabIndex={-1}
      >
        <div className="cart-panel-header">
          <div>
            <span className="cart-panel-kicker">
              {checkoutOpen
                ? "Almost there"
                : "Your selection"}
            </span>

            <h3>
              {checkoutOpen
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
        {showReceipt && order.receipt ? (
          <OrderReceipt key={order.receipt.tracking_token} receipt={order.receipt} />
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
                      onClick={() =>
                        cart.removeItem(item.id)
                      }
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
                        onClick={() =>
                          cart.updateQuantity(
                            item.id,
                            -1
                          )
                        }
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
                onClick={() => {
                  if (
                    window.confirm(
                      "Remove all items from your cart?"
                    )
                  ) {
                    cart.clearCart();
                  }
                }}
              >
                Clear Cart
              </button>
            </div>
          </>
        )}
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
    const previewRestaurant = { slug: restaurantSlug, name: restaurantSlug === "meridian" ? "Meridian" : "Amirtham" };
    return (
      <>
        <Header restaurant={previewRestaurant} />
        {null}
        <main data-restaurant={restaurantSlug}>
          <Hero restaurant={previewRestaurant} />
          <div className="page-state" id="menu" role="status" aria-live="polite">
            <LoaderCircle className="loading-icon" size={38} />
            <h2>Preparing something delicious...</h2>
            <p>Loading the restaurant menu</p>
          </div>
        </main>
      </>
    );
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
      <Header restaurant={restaurant} />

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

      

      <main data-restaurant={restaurantSlug}>
        <Hero restaurant={restaurant} />

        {(order.pending || order.receipt) && <div className="customer-sync-warning" role="status">
          <span>{order.pending ? "Previous order requires verification." : `Last order: ${order.receipt.order_code}`}</span>
          <button type="button" onClick={() => { setShowReceipt(!order.pending); setShowCart(true); }}>{order.pending ? "Check previous order" : "Track order"}</button>
        </div>}

        {categories.length > 0 && (
          <CategoryStrip
            categories={categories}
            onSelect={(id) => {
              setActiveGroup(null);
              setActiveCategory(id);
              document.getElementById("menu")?.scrollIntoView({
                behavior: "smooth",
              });
            }}
          />
        )}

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
                        <VariantMenuCard key={item.id} unit={item} cart={orderingEnabled && !order.pending ? cart : null} />
                      ) : (
                        <MenuCard key={item.id} item={item} cart={orderingEnabled && !order.pending ? cart : null} />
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
