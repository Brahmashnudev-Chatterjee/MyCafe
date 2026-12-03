import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { io } from "socket.io-client";
import { apiRequest, apiUrl } from "../api";
import { useAuth } from "./AuthContext";

const NotificationContext = createContext(null);
const toastDuration = 3500;

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [inbox, setInbox] = useState({ userId: null, items: [] });
  const [toasts, setToasts] = useState([]);
  const [toastHost, setToastHost] = useState(null);
  const nextId = useRef(0);
  const notifications = userId && inbox.userId === userId ? inbox.items : [];
  const visibleToasts = toasts.filter((entry) => !entry.userId || entry.userId === userId);
  const latest = visibleToasts.at(-1);

  const notify = useCallback((message, options = {}) => {
    const entry = { userId, ...options, message, id: ++nextId.current, expiresAt: Date.now() + toastDuration };
    setToasts((current) => [...current.filter((toast) => toast.expiresAt > Date.now()), entry].slice(-3));
  }, [userId]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  useEffect(() => {
    if (!toasts.length) return undefined;
    const expiresAt = Math.min(...toasts.map((entry) => entry.expiresAt));
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((entry) => entry.expiresAt > Date.now()));
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [toasts]);

  useEffect(() => {
    setToasts((current) => current.filter((entry) => !entry.userId || entry.userId === userId));
    if (!userId) {
      setInbox({ userId: null, items: [] });
      return undefined;
    }

    let active = true;
    let loadVersion = 0;
    const received = new Map();
    const load = async () => {
      const version = ++loadVersion;
      try {
        const { notifications: items } = await apiRequest("/notifications");
        if (!active || version !== loadVersion) return;
        const knownIds = new Set(items.map((item) => item._id));
        const pending = [...received.values()].filter((item) => !knownIds.has(item._id)).reverse();
        setInbox({ userId, items: [...pending, ...items].slice(0, 40) });
      } catch {
        // Keep the inbox available if a refresh fails.
      }
    };

    const socket = io(new URL(apiUrl).origin, { withCredentials: true });
    socket.on("notification:new", (notification) => {
      if (!active || received.has(notification._id)) return;
      received.set(notification._id, notification);
      if (received.size > 40) received.delete(received.keys().next().value);
      setInbox((current) => ({
        userId,
        items: [notification, ...(current.userId === userId ? current.items : [])
          .filter((item) => item._id !== notification._id)].slice(0, 40)
      }));
      notify(notification.message, { title: notification.title });
    });
    socket.on("connect", load);
    socket.on("notifications:refresh", load);
    load();
    return () => {
      active = false;
      socket.disconnect();
    };
  }, [notify, userId]);

  async function markRead(id) {
    const { notification } = await apiRequest(`/notifications/${id}/read`, { method: "PATCH" });
    setInbox((current) => current.userId === userId
      ? { ...current, items: current.items.map((item) => item._id === id ? notification : item) }
      : current);
  }

  async function markAllRead() {
    const readIds = new Set(notifications.map((item) => item._id));
    await apiRequest("/notifications/read-all", { method: "PATCH" });
    setInbox((current) => current.userId === userId
      ? { ...current, items: current.items.map((item) => readIds.has(item._id) ? { ...item, isRead: true } : item) }
      : current);
  }

  const announcement = latest && [latest.title, latest.message].filter(Boolean).join(". ");
  const toastRegion = (
    <div className="toast-region">
      <div className="sr-only" role="status" aria-atomic="true">
        {latest?.type !== "error" && announcement}
      </div>
      <div className="sr-only" role="alert" aria-atomic="true">
        {latest?.type === "error" && announcement}
      </div>
      <AnimatePresence initial={false}>
        {[...visibleToasts].reverse().map((toast) => (
            <motion.div className={`notification-toast${toast.type === "error" ? " notification-toast-error" : ""}`} key={toast.id}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>
              <div className="toast-copy">
                {toast.title && <strong>{toast.title}</strong>}
                <span>{toast.message}</span>
              </div>
              <button className="secondary-action toast-dismiss" type="button" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>×</button>
            </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <NotificationContext.Provider value={{ notifications, markRead, markAllRead, notify, setToastHost }}>
      {children}
      {toastHost ? createPortal(toastRegion, toastHost) : toastRegion}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
