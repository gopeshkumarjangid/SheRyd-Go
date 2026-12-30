// ALL backend calls for login / sign up live in this one file.
//
// 1. Create a file called `.env` in the project root (next to package.json) and add:
//      VITE_API_URL=http://localhost:5000/api
// 2. Restart `npm run dev`.
//
// Until VITE_API_URL is set, every call below runs in DEMO MODE: it waits a moment and
// returns a fake success (with `demo: true`) so you can click through the UI.

const BASE = import.meta.env.VITE_API_URL;

const TOKEN_KEY = "sheryd_token";
const USER_KEY = "sheryd_user";

// ---- session helpers (use these in dashboards and route guards) ----
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
};
export const saveSession = ({ token, user }) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
};
export const logout = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

const demo = (result) =>
  new Promise((resolve) => setTimeout(() => resolve({ demo: true, ...result }), 700));

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) logout(); // expired or invalid token
    throw new Error(data.message || "Something went wrong. Please try again.");
  }
  return data;
}

// Photos are files, so signup / login are sent as multipart form data.
function toFormData(fields) {
  const fd = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (value instanceof Blob) fd.append(key, value, value.name || `${key}.jpg`);
    else fd.append(key, value);
  });
  return fd;
}

/**
 * POST /auth/verify-aadhaar        body (JSON): { aadhaar: "123456789012" }
 * Expected response:               { verified: true }  or  { verified: false, message: "..." }
 */
export function verifyAadhaar(aadhaar) {
  if (!BASE) return demo({ verified: true });
  return request("/auth/verify-aadhaar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ aadhaar }),
  });
}

/**
 * POST /auth/signup                body (multipart):
 *   role ("rider" | "captain"), name, phone, email, aadhaar, password, photo (jpeg file),
 *   ride ("own" | "pink", captains only), vehicleNo + vehiclePhoto (captains with own scooty)
 * Response:                        { ok: true, token, user }
 */
export async function signup(fields) {
  if (!BASE) return demo({ ok: true, user: { role: fields.role, name: fields.name } });
  const data = await request("/auth/signup", { method: "POST", body: toFormData(fields) });
  saveSession(data);
  return data;
}

/**
 * POST /auth/login                 body (multipart): role, phone, password, photo (jpeg file)
 * Response:                        { ok: true, token, user }
 */
export async function login(fields) {
  if (!BASE) return demo({ ok: true, user: { role: fields.role } });
  const data = await request("/auth/login", { method: "POST", body: toFormData(fields) });
  saveSession(data);
  return data;
}

/** GET /auth/me  (needs token) -> { user }. Use it on app start to check the saved session. */
export const getMe = () => request("/auth/me");

/** Any protected call, e.g. api("/captain/dashboard") */
export const api = (path, options) => request(path, options);

export async function fetchBlob(path) {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error("Could not load image.");
  return res.blob();
}