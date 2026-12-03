import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import cafeRasaLogo from "../../../logo.png";

export default function PublicLayout() {
  const { pathname, hash } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);

  useEffect(() => {
    setExpanded(false);
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);

  return (
    <div className="public-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header" onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          toggle.current.focus();
        }
      }}>
        <Link className="brand" to="/" onClick={() => setExpanded(false)}>
          <img src={cafeRasaLogo} alt="" width="44" height="44" />
          <span>Café Rasa</span>
        </Link>
        <button ref={toggle} className="nav-toggle" type="button" aria-expanded={expanded} aria-controls="public-navigation" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Close" : "Menu"}
        </button>
        <nav id="public-navigation" className={expanded ? "is-open" : ""} aria-label="Primary navigation" onClick={(event) => { if (event.target.closest("a")) setExpanded(false); }}>
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/about">About</NavLink>
          <NavLink to="/menu">Menu & offers</NavLink>
          <NavLink to="/services">Services & journal</NavLink>
          <NavLink to="/enquiry">Enquiry</NavLink>
          <NavLink className="nav-login" to="/login">Login</NavLink>
        </nav>
      </header>
      <main id="main-content" className="public-main" tabIndex={-1}><Outlet /></main>
      <footer className="site-footer">
        <p>© {new Date().getFullYear()} Café Rasa</p>
        <Link to="/enquiry">Contact Café Rasa</Link>
      </footer>
    </div>
  );
}
