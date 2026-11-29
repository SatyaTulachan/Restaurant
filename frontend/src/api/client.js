import axios from "axios";

// Same-origin by default (nginx / the Vite dev server proxy /api to the backend).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
});

// A 401 on anything except the login call means the session ended: tell the app to show the login page.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || "";
    if (err.response?.status === 401 && !url.includes("/auth/login") && !url.includes("/auth/me")) {
      window.dispatchEvent(new Event("rms:unauthorized"));
    }
    return Promise.reject(err);
  }
);

export function errorMessage(err) {
  const data = err.response?.data;
  if (data?.fields) return Object.values(data.fields).join(", ");
  if (data?.message) return data.message;
  if (err.response?.status === 403) return "You don't have permission to do that.";
  if (err.code === "ERR_NETWORK") return "Can't reach the server. Check your connection.";
  return err.message || "Something went wrong";
}

export default api;
