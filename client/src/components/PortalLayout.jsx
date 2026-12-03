import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useOrderCart } from "../context/OrderCartContext";
import cafeRasaLogo from "../../../logo.png";
import NotificationCenter from "./NotificationCenter";

const navigation = {
  user: [
    ["/user/dashboard", "Dashboard"],
    ["/user/menu", "Menu & offers"],
    ["/user/cart", "Your table order"],
    ["/user/orders", "Live orders"],
    ["/user/bills", "Bills & rewards"],
    ["/user/reviews", "Community"]
  ],
  admin: [
    ["/admin/dashboard", "Dashboard"],
    ["/admin/analytics", "Analytics"],
    ["/admin/users", "Customers"],
    ["/admin/menu", "Menu & inventory"],
    ["/admin/kitchen", "Kitchen queue"],
    ["/admin/billing", "Billing"],
    ["/admin/expenses", "Payroll & costs"],
    ["/admin/offers", "Daily offers"],
    ["/admin/blogs", "Blog CMS"],
    ["/admin/enquiries", "Enquiries"]
  ]
};

export default function PortalLayout({ role }) {
  const { user, logout } = useAuth();
  const { itemCount } = useOrderCart();
  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const menuButton = useRef(null);
  const closeButton = useRef(null);

  useEffect(() => setIsOpen(false), [location.pathname]);
  useEffect(() => { if (isOpen) closeButton.current?.focus(); }, [isOpen]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    function handleResize(event) { if (event.matches) setIsOpen(false); }
    desktop.addEventListener("change", handleResize);
    return () => desktop.removeEventListener("change", handleResize);
  }, []);

  function closeNavigation() {
    setIsOpen(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className={`portal-shell portal-${role}`}>
      {!isOpen && <a className="skip-link" href="#portal-content">Skip to content</a>}
      {isOpen && <div className="portal-scrim" aria-hidden="true" onClick={closeNavigation} />}
      <aside id="portal-sidebar" className={`portal-sidebar${isOpen ? " is-open" : ""}`} onKeyDown={(event) => { if (event.key === "Escape" && isOpen) closeNavigation(); }}>
        <button ref={closeButton} className="portal-drawer-close" type="button" onClick={closeNavigation}>Close navigation</button>
        <NavLink className="portal-brand" to={role === "admin" ? "/admin/dashboard" : "/user/dashboard"} onClick={() => { if (isOpen) closeNavigation(); }}>
          <img src={cafeRasaLogo} alt="" width="42" height="42" />
          <span>Café Rasa</span>
        </NavLink>
        <nav className="portal-nav" aria-label={role === "admin" ? "Admin navigation" : "Customer navigation"}>
          {navigation[role].map(([to, label]) => (
            <NavLink className="portal-nav-link" to={to} key={to} end onClick={() => { if (isOpen) closeNavigation(); }}>{label}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="portal-workspace" inert={isOpen}>
        <header className="portal-topbar">
          <button ref={menuButton} className="portal-menu-button" type="button" aria-label="Open navigation menu" aria-expanded={isOpen} aria-controls="portal-sidebar" onClick={() => setIsOpen(true)}>Menu</button>
          <strong className="portal-user-name">{user?.name}</strong>
          <div className="portal-topbar-actions">{role === "user" && <Link className="table-order-header-button" to="/user/cart" aria-label={itemCount ? `Your table order: ${itemCount} selected item${itemCount === 1 ? "" : "s"}` : "Your table order"}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 8h14l-1 11H6L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>{itemCount > 0 && <b>{itemCount > 99 ? "99+" : itemCount}</b>}</Link>}<NotificationCenter /><button className="portal-logout" type="button" onClick={handleLogout}>Sign out</button></div>
        </header>
        <div id="portal-content" className="portal-content" tabIndex={-1}><Outlet /></div>
      </div>
    </div>
  );
}
