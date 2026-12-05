import { useState } from "react";

import {
  ArrowLeft,
  Clock,
  CalendarClock,
  Wallet,
  ShieldCheck,
} from "lucide-react";

const INITIAL_FORM = {
  name: "",
  mobile: "",
  email: "",
  collectionType: "ASAP",
  collectionTime: "",
  notes: "",
  whatsappConsent: false,
};

function formatMoney(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

export default function CheckoutForm({
  pricing,
  pricingVerified = false,
  pricingLoading = false,
  pricingError = "",
  submitting = false,
  submissionError = "",
  onBack,
  onSubmit,
}) {
  const [form, setForm] = useState(
    INITIAL_FORM
  );

  const [errors, setErrors] = useState({});

  const canSubmit = Boolean(
    pricingVerified &&
    pricing &&
    !pricingLoading &&
    !pricingError &&
    !submitting &&
    typeof onSubmit === "function"
  );

  function updateField(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setErrors((previous) => ({
      ...previous,
      [field]: "",
    }));
  }

  function validateForm() {
    const nextErrors = {};

    const name = form.name.trim();

    const mobile = form.mobile.trim();

    const email = form.email.trim();

    if (
      name.length < 2 ||
      name.length > 150
    ) {
      nextErrors.name =
        "Please enter a valid customer name.";
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      nextErrors.mobile =
        "Enter a valid 10-digit Indian mobile number.";
    }

    if (
      email &&
      (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      )
    ) {
      nextErrors.email =
        "Please enter a valid email address.";
    }

    let collectionTime = null;

    if (
      form.collectionType === "SCHEDULED"
    ) {
      const raw = form.collectionTime;

      if (
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)
      ) {
        nextErrors.collectionTime =
          "Select your collection date and time.";
      } else {
        const date = new Date(
          `${raw}:00+05:30`
        );

        if (
          Number.isNaN(date.getTime()) ||
          date.getTime() <= Date.now()
        ) {
          nextErrors.collectionTime =
            "Collection time must be in the future.";
        } else {
          collectionTime = date.toISOString();
        }
      }
    }

    if (form.notes.length > 500) {
      nextErrors.notes =
        "Special instructions must be within 500 characters.";
    }

    setErrors(nextErrors);

    if (
      Object.keys(nextErrors).length > 0
    ) {
      return null;
    }

    return {
      customer_name: name,

      customer_mobile: `+91${mobile}`,

      customer_email: email,

      requested_collection_time:
        collectionTime,

      notes: form.notes.trim(),

      whatsapp_consent:
        form.whatsappConsent,
    };
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!canSubmit) return;

    const customer = validateForm();

    if (!customer) return;

    onSubmit(customer);
  }

  return (
    <div className="takeaway-checkout">
      <div className="checkout-heading">
        <button
          type="button"
          className="checkout-back-button"
          disabled={submitting}
          onClick={onBack}
        >
          <ArrowLeft size={18} />
          Back to Cart
        </button>

        <h2>Complete Your Order</h2>

        <p>Amirtham - Takeaway</p>
      </div>

      <form onSubmit={handleSubmit}>
        <fieldset
          className="checkout-fieldset"
          disabled={submitting}
        >
          <legend>Customer Details</legend>

          <div className="checkout-field">
            <label htmlFor="checkout-name">
              Customer Name *
            </label>

            <input
              id="checkout-name"
              type="text"
              autoComplete="name"
              maxLength={150}
              required
              value={form.name}
              placeholder="Enter your full name"
              aria-invalid={Boolean(errors.name)}
              onChange={(event) =>
                updateField(
                  "name",
                  event.target.value
                )
              }
            />

            {errors.name && (
              <small role="alert">
                {errors.name}
              </small>
            )}
          </div>

          <div className="checkout-field">
            <label htmlFor="checkout-mobile">
              Mobile Number *
            </label>

            <div className="checkout-mobile-input">
              <span>+91</span>

              <input
                id="checkout-mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                required
                value={form.mobile}
                placeholder="10-digit mobile number"
                aria-invalid={
                  Boolean(errors.mobile)
                }
                onChange={(event) =>
                  updateField(
                    "mobile",
                    event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 10)
                  )
                }
              />
            </div>

            {errors.mobile && (
              <small role="alert">
                {errors.mobile}
              </small>
            )}
          </div>

          <div className="checkout-field">
            <label htmlFor="checkout-email">
              Email (Optional)
            </label>

            <input
              id="checkout-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={form.email}
              placeholder="Enter your email"
              aria-invalid={
                Boolean(errors.email)
              }
              onChange={(event) =>
                updateField(
                  "email",
                  event.target.value
                )
              }
            />

            {errors.email && (
              <small role="alert">
                {errors.email}
              </small>
            )}
          </div>
        </fieldset>

        <fieldset
          className="checkout-fieldset"
          disabled={submitting}
        >
          <legend>Collection Time</legend>

          <div className="checkout-time-options">
            <label
              className={
                form.collectionType === "ASAP"
                  ? "checkout-time-option active"
                  : "checkout-time-option"
              }
            >
              <input
                type="radio"
                name="collection-type"
                value="ASAP"
                checked={
                  form.collectionType === "ASAP"
                }
                onChange={() =>
                  updateField(
                    "collectionType",
                    "ASAP"
                  )
                }
              />

              <Clock size={22} />

              <strong>ASAP</strong>

              <small>
                As soon as ready
              </small>
            </label>

            <label
              className={
                form.collectionType === "SCHEDULED"
                  ? "checkout-time-option active"
                  : "checkout-time-option"
              }
            >
              <input
                type="radio"
                name="collection-type"
                value="SCHEDULED"
                checked={
                  form.collectionType === "SCHEDULED"
                }
                onChange={() =>
                  updateField(
                    "collectionType",
                    "SCHEDULED"
                  )
                }
              />

              <CalendarClock size={22} />

              <strong>Schedule Pickup</strong>

              <small>
                Choose date and time
              </small>
            </label>
          </div>

          {form.collectionType === "SCHEDULED" && (
            <div className="checkout-field">
              <label htmlFor="checkout-time">
                Preferred Pickup Time (IST) *
              </label>

              <input
                id="checkout-time"
                type="datetime-local"
                required
                value={form.collectionTime}
                aria-invalid={
                  Boolean(errors.collectionTime)
                }
                onChange={(event) =>
                  updateField(
                    "collectionTime",
                    event.target.value
                  )
                }
              />

              {errors.collectionTime && (
                <small role="alert">
                  {errors.collectionTime}
                </small>
              )}
            </div>
          )}

          <p className="cart-note">
            Collection time is subject to
            restaurant confirmation.
          </p>
        </fieldset>

        <fieldset
          className="checkout-fieldset"
          disabled={submitting}
        >
          <legend>Additional Information</legend>

          <div className="checkout-field">
            <label htmlFor="checkout-notes">
              Special Instructions (Optional)
            </label>

            <textarea
              id="checkout-notes"
              rows={3}
              maxLength={500}
              value={form.notes}
              placeholder="Any special instructions?"
              onChange={(event) =>
                updateField(
                  "notes",
                  event.target.value
                )
              }
            />

            <small>
              {form.notes.length}/500
            </small>

            {errors.notes && (
              <small role="alert">
                {errors.notes}
              </small>
            )}
          </div>

          <label className="checkout-consent">
            <input
              type="checkbox"
              checked={form.whatsappConsent}
              onChange={(event) =>
                updateField(
                  "whatsappConsent",
                  event.target.checked
                )
              }
            />

            <span>
              I agree to receive order-related
              WhatsApp updates on my mobile number.
            </span>
          </label>
        </fieldset>

        <div className="checkout-payment">
          <Wallet size={23} />

          <div>
            <strong>Pay at Counter</strong>

            <p>
              No online payment required.
              Pay when collecting your order.
            </p>
          </div>
        </div>

        <div className="checkout-bill">
          <h3>Order Summary</h3>

          {pricingVerified && pricing ? (
            <>
              <div className="cart-total-row">
                <span>Original subtotal</span>

                <strong>
                  {formatMoney(
                    pricing.original_subtotal
                  )}
                </strong>
              </div>

              {Number(pricing.discount_amount) > 0 && (
                <div className="cart-total-row cart-savings">
                  <span>Offer savings</span>

                  <strong>
                    - {formatMoney(
                      pricing.discount_amount
                    )}
                  </strong>
                </div>
              )}

              <div className="cart-total-row">
                <span>Discounted subtotal</span>

                <strong>
                  {formatMoney(
                    pricing.discounted_subtotal
                  )}
                </strong>
              </div>

              <div className="cart-total-row">
                <span>
                  GST ({Number(
                    pricing.gst_percent
                  )}%)
                </span>

                <strong>
                  {formatMoney(
                    pricing.gst_amount
                  )}
                </strong>
              </div>

              <div className="cart-total-row cart-final-total">
                <strong>Total Payable</strong>

                <strong>
                  {formatMoney(pricing.total)}
                </strong>
              </div>

              <p className="checkout-verified">
                <ShieldCheck size={16} />
                Prices verified by restaurant
              </p>
            </>
          ) : (
            <p
              className="cart-warning"
              role="status"
            >
              {pricingLoading
                ? "Verifying latest order prices..."
                : pricingError ||
                  "Order pricing must be verified before submission."}
            </p>
          )}

          {submissionError && (
            <p
              className="cart-warning"
              role="alert"
            >
              {submissionError}
            </p>
          )}

          <button
            type="submit"
            className="checkout-button"
            disabled={!canSubmit}
          >
            {submitting
              ? "Placing your order..."
              : "Place Takeaway Order"}
          </button>

          {typeof onSubmit !== "function" && (
            <p className="cart-note">
              Order submission is not yet enabled.
            </p>
          )}
        </div>
      </form>
    </div>
  );
}