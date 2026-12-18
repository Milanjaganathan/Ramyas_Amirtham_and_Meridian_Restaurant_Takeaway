import { useCallback, useEffect, useState } from "react";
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
  FileSpreadsheet,
} from "lucide-react";

import MenuManagement from "./MenuManagement";
import OffersPricing from "./OffersPricing";
import OrderManagement from "./OrderManagement";
import DailySettlementReport from "./DailySettlementReport";
import {
  authenticatedFetch,
  saveAuthTokens,
  getAuthTokens,
  clearAuthTokens,
  setUnauthorizedHandler,
} from "./auth";
import "./AdminApp.css";

const navigation = [
  {
    id: "orders",
    permission: "manage_orders",
    label: "Orders",
    description: "Manage Amirtham & Meridian orders",
    icon: ClipboardList,
  },
  {
    id: "settlement",
    permission: "view_reports",
    label: "Daily Settlement",
    description: "Daily settlement summary",
    icon: FileSpreadsheet,
  },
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
        <p>Sign in to manage Amirtham &amp; Meridian</p>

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
  const [restaurantSlug, setRestaurantSlug] = useState(
    profile.restaurants[0].slug
  );
  const restaurant =
    profile.restaurants.find((entry) => entry.slug === restaurantSlug) ||
    profile.restaurants[0];

  const allPermissions = new Set(
    profile.restaurants.flatMap((entry) => entry.permissions || [])
  );

  const visibleNavigation = navigation.filter((item) => {
    if (item.id === "orders") return allPermissions.has(item.permission);
    if (item.id === "settlement") {
      return (
        allPermissions.has(item.permission) ||
        allPermissions.has("manage_orders")
      );
    }
    return restaurant.permissions.includes(item.permission);
  });

  const currentPage =
    visibleNavigation.find((item) => item.id === activePage) ||
    visibleNavigation[0];

  const isUnifiedPage =
    currentPage?.id === "orders" || currentPage?.id === "settlement";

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
            <h2>Ramyas Hotels</h2>
            <span>Amirtham &amp; Meridian Admin</span>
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

        <div className="admin-sidebar-section-label">MANAGEMENT</div>

        <nav className="admin-navigation" aria-label="Admin navigation">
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
                <span className="admin-nav-copy">
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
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

          <div className="admin-topbar-copy">
            <h1>{currentPage?.label || "Orders"}</h1>
            <p>
              {isUnifiedPage ? (
                <>
                  Managing: <strong>Amirtham &amp; Meridian</strong> ·{" "}
                  {restaurant.role}
                </>
              ) : (
                <>
                  Managing: <strong>{restaurant.name}</strong> · {restaurant.role}
                </>
              )}
            </p>
          </div>

          {!isUnifiedPage && profile.restaurants.length > 1 && (
            <div className="admin-topbar-switcher">
              {profile.restaurants.map((entry) => (
                <button
                  key={entry.slug}
                  type="button"
                  className={entry.slug === restaurant.slug ? "active" : ""}
                  onClick={() => setRestaurantSlug(entry.slug)}
                >
                  {entry.name}
                </button>
              ))}
            </div>
          )}
        </header>

        <div className="admin-content">
          <OrderManagement
            restaurants={profile.restaurants}
            isOrdersView={currentPage?.id === "orders"}
            onOpenOrders={() => setActivePage("orders")}
          />
          {currentPage?.id === "settlement" ? (
            <DailySettlementReport restaurants={profile.restaurants} />
          ) : currentPage?.id === "menu" ? (
            <MenuManagement
              key={restaurant.slug}
              restaurantSlug={restaurant.slug}
              restaurantName={restaurant.name}
            />
          ) : currentPage?.id === "offers" ? (
            <OffersPricing
              key={restaurant.slug}
              restaurantSlug={restaurant.slug}
              restaurantName={restaurant.name}
            />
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
  const [checking, setChecking] = useState(() =>
    Boolean(getAuthTokens().access || getAuthTokens().refresh)
  );
  const [profileError, setProfileError] = useState("");
  const [profileRetry, setProfileRetry] = useState(0);

  const logout = useCallback(() => {
    clearAuthTokens();
    setTokens({ access: null, refresh: null });
    setProfile(null);
    setProfileError("");
    setChecking(false);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout();
    });

    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      if (!tokens.access && !tokens.refresh) {
        setChecking(false);
        return;
      }

      setChecking(true);
      setProfileError("");

      try {
        const response = await authenticatedFetch("/api/cms/me/");
        const data = await response.json().catch(() => ({}));

        if (response.status === 401 || response.status === 403) {
          const authErr = new Error(
            data.detail || "Session expired. Please log in again."
          );
          authErr.isAuthError = true;
          throw authErr;
        }

        if (!response.ok) {
          throw new Error(data.detail || "Unable to verify admin session.");
        }

        if (
          !Array.isArray(data.restaurants) ||
          !data.restaurants.length ||
          data.restaurants.some(
            (entry) =>
              !["amirtham", "meridian"].includes(entry.slug) ||
              typeof entry.name !== "string" ||
              !Array.isArray(entry.permissions)
          )
        ) {
          throw new Error("Invalid restaurant access response.");
        }

        if (!cancelled) {
          setProfile(data);
          setTokens(getAuthTokens());
        }
      } catch (error) {
        if (!cancelled) {
          if (error.isAuthError) {
            logout();
          } else {
            setProfile(null);
            setProfileError(
              error.message || "Unable to reach server. Click Retry."
            );
          }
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
  }, [tokens.access, tokens.refresh, profileRetry, logout]);

  function handleLogin(newTokens) {
    setTokens(newTokens);
    setProfile(null);
    setProfileError("");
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

  if ((tokens.access || tokens.refresh) && !profile && profileError) {
    return (
      <div className="admin-loading" role="status">
        <p>{profileError}</p>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            type="button"
            className="menu-add-button"
            onClick={() => setProfileRetry((value) => value + 1)}
          >
            Retry session check
          </button>
          <button
            type="button"
            className="menu-refresh-button"
            onClick={logout}
          >
            Log out
          </button>
        </div>
      </div>
    );
  }

  if ((!tokens.access && !tokens.refresh) || !profile) {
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
