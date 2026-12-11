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
    <Suspense fallback={isAdminRoute ? <p className="ramyas-route-loading" role="status">Loading restaurant...</p> : (<div className="ramyas-ring-loader" role="status" aria-label="Loading restaurant menu"><div className="ramyas-ring-center" aria-hidden="true"><span className="ramyas-ring-orbit"></span><div className="ramyas-ring-wordmark"><span className="ramyas-ring-name-amirtham">Amirtham</span><span className="ramyas-ring-name-meridian">Meridian</span><span className="ramyas-ring-sub">Ramyas Hotels</span></div></div></div>)}>
      {isAdminRoute ? <AdminApp /> : <App restaurantSlug={isMeridian ? "meridian" : "amirtham"} />}
    </Suspense>
  </React.StrictMode>
);
