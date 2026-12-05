
const ACCESS_KEY = "amirtham_admin_access";
const REFRESH_KEY = "amirtham_admin_refresh";

let refreshPromise = null;
let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function saveAuthTokens(data) {
  if (!data?.access || !data?.refresh) {
    throw new Error("Login response is incomplete.");
  }

  localStorage.setItem(ACCESS_KEY, data.access);
  localStorage.setItem(REFRESH_KEY, data.refresh);

  return {
    access: data.access,
    refresh: data.refresh,
  };
}

export function getAuthTokens() {
  return {
    access: localStorage.getItem(ACCESS_KEY),
    refresh: localStorage.getItem(REFRESH_KEY),
  };
}

export function clearAuthTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function refreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const { refresh } = getAuthTokens();

    if (!refresh) {
      throw new Error("Session expired. Please log in again.");
    }

    const response = await fetch("/api/cms/token/refresh/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.access) {
      throw new Error(
        data.detail || "Session expired. Please log in again."
      );
    }

    const updated = {
      access: data.access,
      refresh: data.refresh || refresh,
    };

    localStorage.setItem(ACCESS_KEY, updated.access);
    localStorage.setItem(REFRESH_KEY, updated.refresh);

    return updated.access;
  })();

  try {
    return await refreshPromise;
  } catch (error) {
    clearAuthTokens();

    if (unauthorizedHandler) {
      unauthorizedHandler();
    }

    throw error;
  } finally {
    refreshPromise = null;
  }
}

export async function authenticatedFetch(url, options = {}) {
  const tokens = getAuthTokens();

  if (!tokens.access) {
    throw new Error("Please log in again.");
  }

  const sendRequest = (accessToken) => {
    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${accessToken}`);

    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }

    return fetch(url, {
      ...options,
      headers,
    });
  };

  let response = await sendRequest(tokens.access);

  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken();
    response = await sendRequest(newAccessToken);
  }

  return response;
}
