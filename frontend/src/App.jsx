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
import useCart from "./features/cart/hooks/useCart";
import useCartPricing from "./features/cart/hooks/useCartPricing";
import CheckoutForm from "./features/cart/components/CheckoutForm";
import OrderReceipt from "./features/cart/components/OrderReceipt";
import useOrderSubmission from "./features/cart/hooks/useOrderSubmission";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Search,
  RefreshCw,
  MessageCircle,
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

import PromotionalPopup from "./features/restaurant/components/PromotionalPopup";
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
    <header className="site-header">
      <div className="header-inner">
        <button
          className="menu-toggle"
          onClick={() =>
            document.getElementById("menu")?.scrollIntoView({
              behavior: "smooth",
            })
          }
          aria-label="Go to menu"
        >
          <Menu size={27} />
        </button>

        <a href="#home" className="brand">
          {restaurant.logo ? (
            <img
              src={restaurant.logo}
              alt={restaurant.name}
              className="brand-logo"
            />
          ) : (
            <span className="brand-mark">
              <Leaf size={27} />
            </span>
          )}

          <span className="brand-copy">
            <strong>{restaurant.name}</strong>
            <small>{restaurant.slug === "amirtham" ? "Pure Vegetarian" : "Multi-cuisine Restaurant"}</small>
          </span>
        </a>

        <div className="header-right">
          {restaurant.slug === "amirtham" && (
            <span className="veg-pill"><span />Veg</span>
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

function Hero({ restaurant, previewImage }) {
  const heroImage = restaurant.hero_image || previewImage;
  const heroStyle = heroImage
    ? { backgroundImage: `url("${heroImage}")` }
    : {};

  return (
    <section
      className={`hero-section ${heroImage ? "has-image" : ""}`}
      style={heroStyle}
      id="home"
    >
      <div className="hero-overlay" />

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
          {restaurant.slug === "amirtham" ? <Leaf size={15} /> : <Utensils size={15} />}
          Freshly prepared • Ramyas
        </span>

        <h1>
          {restaurant.hero_title || "Taste the Best"}
        </h1>

        <p>
          {restaurant.hero_description ||
            restaurant.description ||
            (restaurant.slug === "amirtham"
               ? "Delicious vegetarian favourites, freshly prepared for you."
               : "Discover freshly prepared favourites from Meridian.")}
        </p>

        <a href="#menu" className="primary-button">
          Explore Our Menu
          <ArrowRight size={19} />
        </a>
      </div>

      {!heroImage && (
        <div className="hero-decoration">
          <div className="hero-circle">
            <Utensils size={85} />
            <span>Made with love</span>
          </div>
        </div>
      )}
    </section>
  );
}

function formatSessionTime(value) {
  const [hours, minutes] = value.split(":");
  const hour = Number(hours);

  return `${String(hour % 12 || 12).padStart(2, "0")}:${minutes} ${hour >= 12 ? "PM" : "AM"}`;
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

function MenuCard({ item, cart }) {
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
    <article className={`menu-card${item.availability !== "AVAILABLE" ? " is-unavailable" : ""}`}>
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
          <h3>{item.name}</h3>
        </div>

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

function CartPanel({
  cart,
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
                : `Your Cart (${cart.itemCount})`}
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

            <h3>Your cart is empty</h3>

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

function CartBar({ cart, onClick }) {
  if (cart.itemCount === 0) {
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
          {cart.itemCount}
        </span>
      </span>

      <span className="cart-bar-summary">
        <small>
          {cart.itemCount}{" "}
          {cart.itemCount === 1 ? "item" : "items"}
        </small>

        <strong>
          {money(cart.subtotal)}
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
  const phone = String(
    restaurant.phone || ""
  ).trim();

  const phoneLink = phone.replace(
    /[^\d+]/g,
    ""
  );

  const rawWhatsApp = String(
    restaurant.whatsapp_number || ""
  ).replace(/\D/g, "");

  const whatsappNumber =
    rawWhatsApp.length === 10
      ? `91${rawWhatsApp}`
      : rawWhatsApp.startsWith("0") &&
          rawWhatsApp.length === 11
        ? `91${rawWhatsApp.slice(1)}`
        : rawWhatsApp;

  const validWhatsApp =
    /^[1-9]\d{7,14}$/.test(
      whatsappNumber
    );

  const address = String(
    restaurant.address || ""
  ).trim();

  const mapsUrl = address
    ? "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(
        `${restaurant.name || "Ramyas"}, ${address}`
      )
    : "";

  const email = String(
    restaurant.email || ""
  ).trim();

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-detail">
          <MapPin size={23} />
          <div>
            <strong>Our Location</strong>
            <span>
              {restaurant.address || `Visit ${restaurant.name}`}
            </span>
          </div>
        </div>

        <div className="footer-detail">
          <Clock size={23} />
          <div>
            <strong>Open Hours</strong>
            <span>
              {restaurant.opening_hours || "Contact us for timings"}
            </span>
          </div>
        </div>

        <a
          className="footer-detail footer-link"
          href={
            restaurant.phone
              ? `tel:${restaurant.phone}`
              : "#home"
          }
        >
          <Headset size={23} />
          <div>
            <strong>Customer Support</strong>
            <span>
              {restaurant.phone || `Contact ${restaurant.name}`}
            </span>
          </div>
        </a>
      </div>

      <div className="customer-contact-actions">
        {phoneLink && (
          <a href={`tel:${phoneLink}`}>
            <Phone size={18} />
            Call Us
          </a>
        )}

        {validWhatsApp && (
          <a
            href={`https://wa.me/${whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="customer-whatsapp-link"
          >
            <MessageCircle size={18} />
            WhatsApp
          </a>
        )}

        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MapPin size={18} />
            Get Directions
          </a>
        )}

        {email && (
          <a href={`mailto:${email}`}>
            <Mail size={18} />
            Email Us
          </a>
        )}
      </div>

      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()}{" "}
          {restaurant.name || "Ramyas"}
        </span>

        <div>
          {restaurant.terms_url && (
            <a href={restaurant.terms_url}>Terms</a>
          )}

          {restaurant.privacy_url && (
            <a href={restaurant.privacy_url}>Privacy</a>
          )}

          {restaurant.phone && (
            <a href={`tel:${restaurant.phone}`}>
              Contact Us
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}

function App({ restaurantSlug = "amirtham", previewImage }) {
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
  const [popularSessionId, setPopularSessionId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [menuFilter, setMenuFilter] = useState("all");


  const categories = restaurant?.categories || EMPTY_CATEGORIES;

  const selectedCategory =
    activeCategory === "all" ||
    categories.some(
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

  const [showCart, setShowCart] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);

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

  const popularSessions = categories.filter(
    (category) => category.available_from && category.available_to
  );

  const popularSession =
    popularSessions.find(
      (category) => String(category.id) === popularSessionId
    ) ||
    popularSessions.find((category) => category.session_active) ||
    popularSessions[0];

  const popularItems = useMemo(() => {
    const items = popularSession
      ? popularSession.items || []
      : allItems;

    const popular = items.filter((item) => item.is_popular);
    return popular.length > 0 ? popular : items.slice(0, 4);
  }, [allItems, popularSession]);

  const visibleCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const selected = categories.filter(
      (category) =>
        selectedCategory === "all" ||
        String(category.id) === selectedCategory
    );

    return selected
      .map((category) => ({
        ...category,

        items: (category.items || []).filter((item) => {
          const searchableText = [
            item.name,
            item.description,
            category.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          if (
            query &&
            !searchableText.includes(query)
          ) {
            return false;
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
    categories,
    selectedCategory,
    searchQuery,
    menuFilter,
  ]);

  const visibleItemCount = visibleCategories.reduce(
    (total, category) =>
      total + category.items.length,
    0
  );



  if (orderingEnabled && loading) {
    return (
      <div className="page-state">
        <LoaderCircle className="loading-icon" size={38} />
        <h2>Preparing something delicious...</h2>
        <p>Loading the restaurant menu</p>
      </div>
    );
  }

  if (orderingEnabled && (error || !restaurant)) {
    return (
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

      

      <main>
        <Hero restaurant={restaurant} previewImage={previewImage} />
        <PromotionalPopup
          restaurantSlug={restaurantSlug}
          promotion={restaurant.promotion}
          blocked={showCart || Boolean(order.pending) || Boolean(refreshError) || restaurant.accepting_orders !== true || allItems.length === 0}
        />

        {(order.pending || order.receipt) && <div className="customer-sync-warning" role="status">
          <span>{order.pending ? "Previous order requires verification." : `Last order: ${order.receipt.order_code}`}</span>
          <button type="button" onClick={() => { setShowReceipt(!order.pending); setShowCart(true); }}>{order.pending ? "Check previous order" : "Track order"}</button>
        </div>}

        {categories.length > 0 && (
          <CategoryStrip
            categories={categories}
            onSelect={(id) => {
              setActiveCategory(id);
              document.getElementById("menu")?.scrollIntoView({
                behavior: "smooth",
              });
            }}
          />
        )}

        <section className="popular-section">
          <div className="popular-heading">
            <h2>Popular Dishes</h2>
            <button
              onClick={() =>
                document.getElementById("menu")?.scrollIntoView({
                  behavior: "smooth",
                })
              }
            >
              View Menu <ArrowRight size={17} />
            </button>
          </div>

          {popularSessions.length > 0 && (
            <nav
              className="popular-session-nav"
              aria-label="Food sessions"
            >
              {popularSessions.map((category) => {
                const selected = popularSession?.id === category.id;

                return (
                  <button
                    type="button"
                    key={category.id}
                    className={`popular-session-tab${selected ? " active" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      setPopularSessionId(String(category.id))
                    }
                  >
                    <strong>{category.name}</strong>
                    <small>
                      {formatSessionTime(category.available_from)}
                      {" - "}
                      {formatSessionTime(category.available_to)}
                    </small>
                  </button>
                );
              })}
            </nav>
          )}

          {popularItems.length > 0 ? (
            <div className="menu-grid popular-grid">
              {popularItems.map((item) => (
                <MenuCard
                  key={item.id}
                  item={item}
                  cart={orderingEnabled && !order.pending ? cart : null}
                />
              ))}
            </div>
          ) : (
            <div className="empty-menu">
              <Utensils size={36} />
              <h3>
                {popularSession
                  ? `No dishes in ${popularSession.name}`
                  : "Our menu is being prepared"}
              </h3>
              <p>Our delicious dishes will appear here soon.</p>
            </div>
          )}
        </section>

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

              <div className="category-tabs">
                <button
                  className={`category-tab ${
                    selectedCategory === "all" ? "active" : ""
                  }`}
                  onClick={() => setActiveCategory("all")}
                >
                  All items
                </button>

                {categories.map((category) => (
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
                      setActiveCategory("all");
                    }}
                  >
                    Show All Menu Items
                  </button>
                </div>
              )}

              {visibleCategories.map((category) => (
                <section className="menu-category" key={category.id}>
                  <div className="category-heading">
                    <h3>{category.name}</h3>
                    <span>
                      {category.items?.length || 0} items
                    </span>
                  </div>

                  {category.items?.length ? (
                    <div className="menu-grid">
                      {category.items.map((item) => (
                        <MenuCard
                          key={item.id}
                          item={item}
                          cart={orderingEnabled && !order.pending ? cart : null}
                        />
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
          onClick={() => { setShowReceipt(false); setShowCart(true); }}
        />
      )}

      {orderingEnabled && showCart && (
        <CartPanel
          cart={cart}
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
