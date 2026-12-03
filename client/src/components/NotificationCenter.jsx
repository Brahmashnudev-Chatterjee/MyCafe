import { AnimatePresence, motion } from "framer-motion";
import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../context/NotificationContext";

function timestamp(value) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export default function NotificationCenter() {
  const { notifications, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const bell = useRef(null);
  const notificationPanelId = useId();
  const unreadCount = notifications.filter((item) => !item.isRead).length;

  async function openNotification(notification) {
    if (!notification.isRead) {
      try {
        await markRead(notification._id);
      } catch {
        return;
      }
    }
    setOpen(false);
    if (notification.link) navigate(notification.link);
  }

  async function clearUnread() {
    try {
      await markAllRead();
    } catch {
      // Keep the existing unread state if the network request does not complete.
    }
  }

  return <div className="notification-center" onKeyDown={(event) => { if (event.key === "Escape" && open) { setOpen(false); bell.current.focus(); } }}>
    <button ref={bell} className="notification-bell" type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} aria-expanded={open} aria-controls={open ? notificationPanelId : undefined} onClick={(event) => {
      event.currentTarget.focus();
      setOpen((value) => !value);
    }}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{unreadCount > 0 && <b aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</b>}
    </button>
    <AnimatePresence>{open && <motion.section id={notificationPanelId} className="notification-popover" aria-label="Notifications" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header><div><strong>Notifications</strong><span>{unreadCount ? `${unreadCount} unread` : "All caught up"}</span></div><button type="button" onClick={clearUnread} disabled={!unreadCount}>Mark all read</button></header>
      <div className="notification-list">{notifications.length === 0 ? <p className="notification-empty">No notifications yet.</p> : notifications.map((notification) => <button className={`notification-item${notification.isRead ? "" : " is-unread"}`} type="button" key={notification._id} onClick={() => openNotification(notification)}><strong>{notification.title}</strong><span>{notification.message}</span><time>{timestamp(notification.createdAt)}</time></button>)}</div>
    </motion.section>}</AnimatePresence>
  </div>;
}
