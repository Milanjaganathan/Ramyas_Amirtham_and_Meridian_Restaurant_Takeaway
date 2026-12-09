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
    <Suspense fallback={<p className="ramyas-route-loading" role="status">Loading restaurant...</p>}>
      {isAdminRoute ? <AdminApp /> : <App restaurantSlug={isMeridian ? "meridian" : "amirtham"} />}
    </Suspense>
  </React.StrictMode>
);
