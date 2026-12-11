import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import "./restaurant-navigation.css";

const App = lazy(() => import("./App.jsx"));
const AdminApp = lazy(() => import("./admin/AdminApp.jsx"));

const path = window.location.pathname.replace(/\/+$/, "") || "/";
const isAdminRoute = path === "/admin" || path.startsWith("/admin/");
const isMeridian = path === "/meridian";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={isAdminRoute ? <p className="ramyas-route-loading" role="status">Loading restaurant...</p> : (<div className="ramyas-entry-shell" role="status" aria-live="polite"><div className="ramyas-entry-photo" aria-hidden="true"></div><div className="ramyas-entry-status">Preparing your menu<span className="ramyas-entry-line" aria-hidden="true"></span></div></div>)}>
      {isAdminRoute ? <AdminApp /> : <App restaurantSlug={isMeridian ? "meridian" : "amirtham"} />}
    </Suspense>
  </React.StrictMode>
);
