import { useEffect, useState } from "react";
import {
  Utensils,
  ClipboardList,
  Tags,
  LogOut,
  Menu,
  X,
  Store,
  LoaderCircle,
  AlertCircle,
} from "lucide-react";

import MenuManagement from "./MenuManagement";
import OffersPricing from "./OffersPricing";
import OrderManagement from "./OrderManagement";
import {
  authenticatedFetch,
  saveAuthTokens,
  getAuthTokens,
  clearAuthTokens,
  setUnauthorizedHandler,
} from "./auth";
import "./AdminApp.css";

const navigation = [
  {id:"orders", permission:"manage_orders", label:"Orders", description:"Receive and manage takeaway orders", icon:ClipboardList},
  {
    id: "menu",
    permission: "manage_menu",
    label: "Menu Management",
    description: "Manage food items and categories",
    icon: Utensils,
  },
  {
    id: "offers",
    permission: "manage_offers",
    label: "Offers & Pricing",
    description: "Manage offers and special pricing",
    icon: Tags,
  },
];

function LoginPage({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/cms/login/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || data.non_field_errors?.[0] || "Invalid login details."
        );
      }

      const tokens = saveAuthTokens(data);
      onLogin(tokens);
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-page">
      <div className="admin-login-card">
        <div className="admin-login-logo">
          <Store size={30} />
        </div>

        <h1>Ramyas Takeaway Admin</h1>
        <p>Sign in to manage your restaurant website</p>

        <form onSubmit={handleSubmit}>
          {error && (
            <div className="admin-alert admin-alert-error">
              <AlertCircle size={17} />
              {error}
            </div>
          )}

          <label htmlFor="admin-username">Username</label>
          <input
            id="admin-username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter username"
            autoComplete="username"
            required
          />

          <label htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter password"
            autoComplete="current-password"
            required
          />

          <button type="submit" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle className="admin-spin" size={18} />
                Signing in...
              </>
            ) : (
              "Sign In"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

function AdminLayout({ profile, activePage, setActivePage, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [restaurantSlug, setRestaurantSlug] = useState(profile.restaurants[0].slug);
  const restaurant = profile.restaurants.find((entry) => entry.slug === restaurantSlug)
    || profile.restaurants[0];
  const visibleNavigation = navigation.filter(
    (item) => restaurant.permissions.includes(item.permission)
  );
  const currentPage = visibleNavigation.find((item) => item.id === activePage)
    || visibleNavigation[0];

  return (
    <div className="admin-layout">
      {sidebarOpen && (
        <button
          type="button"
          className="admin-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-sidebar-brand">
          <div className="admin-brand-icon">
            <Store size={24} />
          </div>
          <div>
            <h2>{restaurant.name}</h2>
            <span>Admin Panel</span>
          </div>
          <button
            type="button"
            className="admin-mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        {profile.restaurants.length > 1 && (
          <label className="admin-restaurant-picker">
            Select restaurant
            <select
              value={restaurant.slug}
              onChange={(event) => {
                setRestaurantSlug(event.target.value);
                setActivePage("menu");
                setSidebarOpen(false);
              }}
            >
              {profile.restaurants.map((entry) => (
                <option key={entry.slug} value={entry.slug}>{entry.name}</option>
              ))}
            </select>
          </label>
        )}

        <div className="admin-sidebar-section-label">MANAGEMENT</div>

        <nav className="admin-navigation">
          {visibleNavigation.map((item) => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                key={item.id}
                className={`admin-nav-item ${
                  currentPage?.id === item.id ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.id);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={19} />
                <span className="admin-nav-copy"><strong>{item.label}</strong><small>{item.description}</small></span>
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-user-info">
            <div className="admin-user-avatar">
              {(profile?.username || "A").charAt(0).toUpperCase()}
            </div>
            <div className="admin-user-details">
              <strong>{profile?.username || "Admin"}</strong>
              <span>{restaurant.role}</span>
            </div>
          </div>

          <button
            type="button"
            className="admin-logout-button"
            onClick={onLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-mobile-menu"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open admin navigation"
          >
            <Menu size={22} />
          </button>

          <div>
            <h1>
              {currentPage?.label || "Dashboard"}
            </h1>
            <p>Managing: <strong>{restaurant.name}</strong> · {restaurant.role}</p>
          </div>
        </header>

        <div className="admin-content">
          <OrderManagement restaurantSlug={restaurant.slug} restaurants={profile.restaurants} active={currentPage?.id === "orders"} onOpen={() => setActivePage("orders")} onSwitch={setRestaurantSlug} />
          {currentPage?.id === "menu" ? (
            <MenuManagement key={restaurant.slug} restaurantSlug={restaurant.slug} restaurantName={restaurant.name} />
          ) : currentPage?.id === "offers" ? (
            <OffersPricing key={restaurant.slug} restaurantSlug={restaurant.slug} restaurantName={restaurant.name} />
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default function AdminApp() {
  const [tokens, setTokens] = useState(() => getAuthTokens());
  const [profile, setProfile] = useState(null);
  const [activePage, setActivePage] = useState("orders");
  const [checking, setChecking] = useState(Boolean(getAuthTokens().access));
  const [profileError, setProfileError] = useState("");
  const [profileRetry, setProfileRetry] = useState(0);

  function logout() {
    clearAuthTokens();
    setTokens({ access: null, refresh: null });
    setProfile(null);
    setProfileError("");
    setChecking(false);
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });

    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      if (!tokens.access) {
        setChecking(false);
        return;
      }

      setChecking(true);
      setProfileError("");

      try {
        const response = await authenticatedFetch("/api/cms/me/");
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.detail || "Unable to verify admin session.");
        }

        if (!Array.isArray(data.restaurants) || !data.restaurants.length ||
            data.restaurants.some((entry) =>
              !["amirtham", "meridian"].includes(entry.slug) ||
              typeof entry.name !== "string" ||
              !Array.isArray(entry.permissions)
            )) {
          throw new Error("Invalid restaurant access response.");
        }

        if (!cancelled) {
          setProfile(data);
        }
      } catch (error) {
        if (!cancelled) {
          setProfile(null);
          setProfileError(error.message || "Session expired. Please log in again.");
          if (error.code !== "REFRESH_THROTTLED") logout();
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [tokens.access, profileRetry]);

  function handleLogin(newTokens) {
    setTokens(newTokens);
    setProfile(null);
    setChecking(true);
  }

  if (checking) {
    return (
      <div className="admin-loading">
        <LoaderCircle className="admin-spin" size={30} />
        <p>Checking admin session...</p>
      </div>
    );
  }

  if (tokens.access && !profile && profileError) {
    return (
      <div className="admin-loading" role="status">
        <p>{profileError}</p>
        <button type="button" onClick={() => setProfileRetry(value => value + 1)}>Retry session check</button>
        <button type="button" onClick={logout}>Log out</button>
      </div>
    );
  }

  if (!tokens.access || !profile) {
    return (
      <LoginPage
        key={tokens.access || "logged-out"}
        onLogin={handleLogin}
      />
    );
  }

  return (
    <AdminLayout
      profile={profile}
      activePage={activePage}
      setActivePage={setActivePage}
      onLogout={logout}
    />
  );
}
