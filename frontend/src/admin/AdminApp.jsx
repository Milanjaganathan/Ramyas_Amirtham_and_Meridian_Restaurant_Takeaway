
import { useEffect, useState } from "react";
import {
  Utensils,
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
    id: "menu",
    label: "Menu Management",
    description: "Manage food items and categories",
    icon: Utensils,
  },
  {
    id: "offers",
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

        <h1>Amirtham Admin</h1>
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

function PlaceholderPage({ activePage }) {
  const currentPage = navigation.find((item) => item.id === activePage);

  return (
    <div className="admin-placeholder">
      <div className="admin-placeholder-icon">
        {currentPage && <currentPage.icon size={32} />}
      </div>
      <h2>{currentPage?.label}</h2>
      <p>This section will be available in the next development step.</p>
    </div>
  );
}

function AdminLayout({ profile, activePage, setActivePage, onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
            <h2>Amirtham</h2>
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

        <div className="admin-sidebar-section-label">MANAGEMENT</div>

        <nav className="admin-navigation">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                key={item.id}
                className={`admin-nav-item ${
                  activePage === item.id ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.id);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={19} />
                <span>{item.label}</span>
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
              <span>Administrator</span>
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
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>

          <div>
            <h1>
              {navigation.find((item) => item.id === activePage)?.label}
            </h1>
            <p>Amirtham Restaurant Management</p>
          </div>
        </header>

        <div className="admin-content">
          {activePage === "menu" ? (
            <MenuManagement />
          ) : (
            activePage === "offers" ? (
              <OffersPricing />
            ) : (
              <PlaceholderPage activePage={activePage} />
            )
          )}
        </div>
      </main>
    </div>
  );
}

export default function AdminApp() {
  const [tokens, setTokens] = useState(() => getAuthTokens());
  const [profile, setProfile] = useState(null);
  const [activePage, setActivePage] = useState("menu");
  const [checking, setChecking] = useState(Boolean(getAuthTokens().access));
  const [profileError, setProfileError] = useState("");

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

        if (!cancelled) {
          setProfile(data);
        }
      } catch (error) {
        if (!cancelled) {
          setProfile(null);
          setProfileError(error.message || "Session expired. Please log in again.");
          logout();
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
  }, [tokens.access]);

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
