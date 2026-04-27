// Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co)
import { API_BASE_URL } from "../config";
import { auth } from "../firebaseApp";

function isLocalhost() {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1";
}

function buildCandidateUrls(path) {
  const urls = [];
  const trimmed = String(path || "");
  const isApiPath = trimmed.startsWith("/api/");

  if (API_BASE_URL) {
    urls.push(`${API_BASE_URL}${trimmed}`);
  } else {
    urls.push(trimmed);
  }

  // Dev fallback: if frontend runs on localhost and base URL is missing/wrong,
  // retry against common local FastAPI address.
  if (isApiPath && isLocalhost()) {
    urls.push(`http://localhost:8000${trimmed}`);
    urls.push(`http://127.0.0.1:8000${trimmed}`);
    urls.push(`http://localhost:8001${trimmed}`);
    urls.push(`http://127.0.0.1:8001${trimmed}`);
  }

  return [...new Set(urls)];
}

async function getBearerToken(required = true) {
  const user = auth.currentUser;
  if (!user) {
    if (!required) return "";
    throw new Error("User not authenticated");
  }
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

export async function apiRequest(path, { method = "GET", body } = {}) {
  const authorization = await getBearerToken(false);
  const headers = {};
  if (authorization) headers.Authorization = authorization;

  const options = { method, headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const urls = buildCandidateUrls(path);
  let response;

  for (const url of urls) {
    try {
      response = await fetch(url, options);
      if (response.status !== 404) break;
    } catch {
      // Try next URL candidate
    }
  }

  if (!response) {
    throw new Error(
      `Backend API is unreachable. Tried: ${urls.join(", ")}. Start FastAPI server and verify VITE_API_BASE_URL.`
    );
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || `API error (${response.status})`);
  }
  return payload?.data;
}

export async function apiFormRequest(path, { formData, method = "POST" }) {
  const authorization = await getBearerToken(true);
  const urls = buildCandidateUrls(path);
  let response;
  for (const url of urls) {
    try {
      response = await fetch(url, {
        method,
        headers: { Authorization: authorization },
        body: formData,
      });
      if (response.status !== 404) break;
    } catch {
      // Try next URL candidate
    }
  }

  if (!response) {
    throw new Error(
      `Backend API is unreachable. Tried: ${urls.join(", ")}. Start FastAPI server and verify VITE_API_BASE_URL.`
    );
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error || `API error (${response.status})`);
  }
  return payload?.data;
}

export function createPollingSubscription(loader, callback, intervalMs = 5000) {
  let active = true;
  let busy = false;

  async function run() {
    if (!active || busy) return;
    busy = true;
    try {
      const data = await loader();
      if (active) callback(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Polling error:", err);
      if (active) callback([]);
    } finally {
      busy = false;
    }
  }

  run();
  const id = setInterval(run, intervalMs);
  return () => {
    active = false;
    clearInterval(id);
  };
}
