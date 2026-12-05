import useRestaurant from "../../features/restaurant/hooks/useRestaurant.js";
import heroImage from "./meridian-food.webp";
import "./MeridianLanding.css";

const formatPrice = (value) => {
  if (value == null || value === "") return "Price unavailable";
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0
    ? amount.toLocaleString("en-IN", { style: "currency", currency: "INR" })
    : "Price unavailable";
};

export default function MeridianLanding() {
  const { restaurant, loading, error, refreshing, refreshError, refresh } = useRestaurant("meridian");
  const categories = restaurant?.categories || [];

  return (
    <main className="meridian-landing">
      <header className="meridian-brand-header">
        <span>RAMYAS HOTELS · TRICHY</span>
        <h1>{restaurant?.name || "Meridian"}</h1>
        <p>Multi-cuisine restaurant</p>
      </header>
      <section className="meridian-hero">
        <div>
          <p className="meridian-kicker">Freshly prepared · Takeaway</p>
          <h2>Taste the best.</h2>
          <p>Discover delicious favourites from Meridian.</p>
          <a className="meridian-menu-link" href="#meridian-menu">Explore menu</a>
        </div>
        <img src={heroImage} alt="Biryani served in a bowl" width="554" height="554" decoding="async" />
      </section>
      <section id="meridian-menu" className="meridian-menu">
        <div className="meridian-menu-heading">
          <h2>Explore our menu</h2>
          <button type="button" onClick={refresh} disabled={loading || refreshing}>{refreshing ? "Refreshing…" : "Refresh"}</button>
        </div>
        <p className="meridian-notice" role="status">Menu preview only. Meridian online ordering is not enabled yet.</p>
        {loading ? <p role="status">Loading menu…</p> : error ? (
          <p role="status">Meridian menu is not available yet. Please check back later.</p>
        ) : (
          <>
            {refreshError && <p role="status">Menu may not be current. Please refresh.</p>}
            {categories.length === 0 && <p>Menu items will appear when the restaurant publishes them.</p>}
            {categories.map((category) => (
              <section className="meridian-category" key={category.id}>
                <h3>{category.name}</h3>
                {category.items.length === 0 ? <p>No items listed.</p> : (
                  <ul className="meridian-menu-list">
                    {category.items.map((item) => (
                      <li key={item.id}>
                        <div><strong>{item.name}</strong>{item.description && <p>{item.description}</p>}</div>
                        <span>{formatPrice(item.pricing?.selling_price ?? item.price)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </>
        )}
      </section>
      <footer className="meridian-footer">Meridian · Ramyas Hotels, Trichy</footer>
    </main>
  );
}
