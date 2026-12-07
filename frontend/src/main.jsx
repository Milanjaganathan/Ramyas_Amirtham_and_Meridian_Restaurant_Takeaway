import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./restaurant-navigation.css";
import ramyasHotelsLogo from "./assets/ramyas-official/ramyas-hotels.webp";

const App = lazy(() => import("./App.jsx"));
const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));
const MeridianLanding = lazy(() => import("./pages/meridian/MeridianLanding.jsx"));

const path = window.location.pathname.replace(/\/+$/, "") || "/";
const isAdminRoute = path === "/admin" || path.startsWith("/admin/");
const isMeridian = path === "/meridian";

function RestaurantNavigation() {
  return (
    <nav className="ramyas-brand-nav" aria-label="Choose restaurant">
      <a className="ramyas-brand-name" href="/" aria-label="Ramyas Hotels home">
        <img src={ramyasHotelsLogo} alt="Ramyas Hotels" className="ramyas-hotel-logo" />
      </a>
      <div className="ramyas-brand-links">
        <a href="/amirtham" aria-current={!isMeridian ? "page" : undefined}>Amirtham</a>
        <a href="/meridian" aria-current={isMeridian ? "page" : undefined}>Meridian</a>
      </div>
    </nav>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {!isAdminRoute && <RestaurantNavigation />}
    <Suspense fallback={<p className="ramyas-route-loading" role="status">Loading restaurant...</p>}>
      {isAdminRoute ? <AdminApp /> : isMeridian ? <MeridianLanding /> : <App />}
    </Suspense>
  </React.StrictMode>
);
