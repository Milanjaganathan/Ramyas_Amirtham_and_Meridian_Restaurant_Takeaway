import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const MENU_ENDPOINTS = {
  amirtham: "/api/menu/public/amirtham/",
  meridian: "/api/menu/public/meridian/",
};

const REFRESH_INTERVAL = 30000;
const REQUEST_TIMEOUT = 15000;

export default function useRestaurant(slug = "amirtham") {
  const menuEndpoint = Object.hasOwn(MENU_ENDPOINTS, slug)
    ? MENU_ENDPOINTS[slug]
    : null;
  const [restaurant, setRestaurant] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");

  const [lastUpdated, setLastUpdated] = useState(null);

  const mountedRef = useRef(false);
  const dataRef = useRef(null);
  const requestRef = useRef(null);

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return false;

    if (!menuEndpoint) {
      setLoading(false);
      setError("Invalid restaurant.");
      return false;
    }

    // Avoid overlapping requests.
    if (requestRef.current) return false;

    const controller = new AbortController();

    requestRef.current = controller;

    const timeout = window.setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT);

    const hasExistingData = Boolean(dataRef.current);

    if (hasExistingData) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await fetch(menuEndpoint, {
        method: "GET",

        headers: {
          Accept: "application/json",
        },

        cache: "no-store",
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(
          `Unable to load menu (${response.status}).`
        );
      }

      const data = await response.json();

      if (
        !data.restaurant ||
        data.restaurant.slug !== slug ||
        !Array.isArray(data.categories)
      ) {
        throw new Error(
          "Invalid restaurant menu response."
        );
      }

      // Preserve the existing App.jsx data structure.
      const normalized = {
        ...data.restaurant,
        menuGroups: Array.isArray(data.menu_groups) ? data.menu_groups : [],
        variantGroups: Array.isArray(data.variant_groups) ? data.variant_groups : [],

        categories: data.categories.map(
          (category) => ({
            ...category,

            items: Array.isArray(category.items)
              ? category.items
              : [],
          })
        ),
      };

      if (
        !mountedRef.current ||
        requestRef.current !== controller
      ) {
        return false;
      }

      dataRef.current = normalized;

      setRestaurant(normalized);
      setError("");
      setRefreshError("");
      setLastUpdated(new Date().toISOString());

      return true;

    } catch (err) {
      if (
        !mountedRef.current ||
        requestRef.current !== controller
      ) {
        return false;
      }

      const message =
        err.name === "AbortError"
          ? "Menu request timed out. Please try again."
          : err.message || "Unable to load the menu.";

      if (dataRef.current) {
        // Retain the last successful menu.
        setRefreshError(
          "Unable to refresh the menu. " +
          "Displayed prices and availability " +
          "may not be current."
        );
      } else {
        setError(message);
      }

      return false;

    } finally {
      window.clearTimeout(timeout);

      if (requestRef.current === controller) {
        requestRef.current = null;

        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
  }, [menuEndpoint, slug]);

  useEffect(() => {
    mountedRef.current = true;

    refresh();

    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine !== false
      ) {
        refresh();
      }
    }, REFRESH_INTERVAL);

    function handleVisibility() {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine !== false
      ) {
        refresh();
      }
    }

    function handleOnline() {
      refresh();
    }

    function handleOffline() {
      if (dataRef.current) {
        setRefreshError(
          "You are offline. Displayed menu details " +
          "may not be current."
        );
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    window.addEventListener(
      "online",
      handleOnline
    );

    window.addEventListener(
      "offline",
      handleOffline
    );

    return () => {
      mountedRef.current = false;

      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );

      window.removeEventListener(
        "online",
        handleOnline
      );

      window.removeEventListener(
        "offline",
        handleOffline
      );

      const pendingRequest = requestRef.current;

      requestRef.current = null;

      if (pendingRequest) {
        pendingRequest.abort();
      }
    };
  }, [refresh]);

  return {
    restaurant,
    loading,
    error,

    refreshing,
    refreshError,
    lastUpdated,

    refresh,
  };
}
