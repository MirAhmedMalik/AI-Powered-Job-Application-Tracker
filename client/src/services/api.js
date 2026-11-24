import axios from "axios";

// In dev, Vite proxies /api to localhost:5000. In production, vercel.json forwards /api to the API
// (recommended), or VITE_API_URL points straight at it.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 90_000,
  withCredentials: true, // refresh cookie
  headers: { "X-Requested-With": "jobtracker" },
});

// The access token lives only in memory, never in browser storage.
// After a reload we get a new one from the httpOnly refresh cookie.
let accessToken = "";
export const setAccessToken = (token) => { accessToken = token || ""; };

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// many requests can fail together: they all wait for one refresh
let refreshing = null;
export function refreshSession() {
  refreshing ??= api
    .post("/auth/refresh")
    .then((res) => {
      setAccessToken(res.data.token);
      return res.data;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

const OWN_401 = ["/auth/login", "/auth/register", "/auth/demo", "/auth/refresh", "/auth/logout"];

// access token ran out (every 15 minutes) -> refresh once and repeat the request
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const { config, response } = err;
    if (response?.status !== 401 || !config || config._retried || OWN_401.includes(config.url)) throw err;
    try {
      await refreshSession();
    } catch (refreshErr) {
      if (refreshErr.response?.status !== 401) throw refreshErr;
      window.dispatchEvent(new Event("auth:expired"));
      throw err;
    }
    return api({ ...config, _retried: true });
  }
);

export default api;
