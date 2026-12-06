const defaultApiOrigin = import.meta.env.DEV ? "http://localhost:5000" : window.location.origin;
export const apiUrl = import.meta.env.VITE_API_URL || `${defaultApiOrigin}/api/v1`;
let csrfToken;

export async function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && !csrfToken) {
    const csrfResponse = await fetch(`${apiUrl}/auth/csrf`, { credentials: "include" });
    if (!csrfResponse.ok) throw new Error("Unable to initialize request security");
    ({ csrfToken } = await csrfResponse.json());
  }

  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method) ? { "X-CSRF-Token": csrfToken } : {}),
      ...options.headers
    }
  });

  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}
