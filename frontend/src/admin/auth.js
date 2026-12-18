const ACCESS_KEY = "amirtham_admin_access";
const REFRESH_KEY = "amirtham_admin_refresh";
const REFRESH_BUFFER_MS = 5 * 60 * 1000;

let refreshPromise = null;
let refreshBlockedUntil = 0;
let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function authExpiredError(message = "Session expired. Please log in again.") {
  const error = new Error(message);
  error.isAuthError = true;
  return error;
}

function recoverableError(message, code = "NETWORK_ERROR") {
  const error = new Error(message);
  error.isAuthError = false;
  error.code = code;
  return error;
}

function refreshLimitError(seconds) {
  const error = recoverableError(
    `Too many session refresh requests. Retry in ${seconds} seconds.`,
    "REFRESH_THROTTLED"
  );
  return error;
}

function parseJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function isTokenExpiringSoon(token, bufferMs = REFRESH_BUFFER_MS) {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return true;
  return payload.exp * 1000 - Date.now() <= bufferMs;
}

export function saveAuthTokens(data) {
  if (!data?.access || !data?.refresh) {
    throw new Error("Login response is incomplete.");
  }

  refreshBlockedUntil = 0;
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
  refreshBlockedUntil = 0;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function runWithCrossTabLock(fn) {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request("ramyas_admin_token_refresh", fn);
  }
  return fn();
}

async function performTokenRefresh(staleAccessToken = null) {
  if (Date.now() < refreshBlockedUntil) {
    throw refreshLimitError(
      Math.max(1, Math.ceil((refreshBlockedUntil - Date.now()) / 1000))
    );
  }

  return runWithCrossTabLock(async () => {
    const latest = getAuthTokens();

    // Another tab or concurrent request already refreshed the access token.
    if (
      latest.access &&
      latest.access !== staleAccessToken &&
      !isTokenExpiringSoon(latest.access, 30000)
    ) {
      return latest.access;
    }

    if (!latest.refresh) {
      clearAuthTokens();
      unauthorizedHandler?.();
      throw authExpiredError("Session expired. Please log in again.");
    }

    let response;
    try {
      response = await fetch("/api/cms/token/refresh/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refresh: latest.refresh }),
      });
    } catch {
      throw recoverableError(
        "Unable to reach the server to refresh session. Retrying shortly."
      );
    }

    const data = await response.json().catch(() => ({}));

    if (response.status === 429) {
      const header = Number(response.headers.get("Retry-After"));
      const seconds = Number.isFinite(header) && header > 0 ? Math.ceil(header) : 60;
      refreshBlockedUntil = Date.now() + seconds * 1000;
      throw refreshLimitError(seconds);
    }

    if (response.status === 401 || response.status === 403) {
      const afterWait = getAuthTokens();
      if (
        afterWait.access &&
        afterWait.access !== latest.access &&
        !isTokenExpiringSoon(afterWait.access, 30000)
      ) {
        return afterWait.access;
      }

      clearAuthTokens();
      unauthorizedHandler?.();
      throw authExpiredError(
        data.detail || "Session expired. Please log in again."
      );
    }

    if (!response.ok || !data.access) {
      throw recoverableError(
        data.detail || "Temporary server issue while refreshing session.",
        "SERVER_ERROR"
      );
    }

    const updated = {
      access: data.access,
      refresh: data.refresh || latest.refresh,
    };

    localStorage.setItem(ACCESS_KEY, updated.access);
    localStorage.setItem(REFRESH_KEY, updated.refresh);

    return updated.access;
  });
}

async function refreshAccessToken(staleAccessToken = null) {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = performTokenRefresh(staleAccessToken).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function authenticatedFetch(url, options = {}) {
  const tokens = getAuthTokens();

  if (!tokens.access && !tokens.refresh) {
    throw authExpiredError("Please log in again.");
  }

  let activeAccess = tokens.access;
  if (!activeAccess || isTokenExpiringSoon(activeAccess)) {
    try {
      activeAccess = await refreshAccessToken(activeAccess);
    } catch (error) {
      if (error.isAuthError || !activeAccess || isTokenExpiringSoon(activeAccess, 0)) {
        throw error;
      }
      // Existing access token is still valid; continue using it on transient network hiccup.
    }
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

  let response = await sendRequest(activeAccess);

  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken(activeAccess);
    response = await sendRequest(newAccessToken);
  }

  return response;
}
