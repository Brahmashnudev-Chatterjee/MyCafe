import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import BrandLink from "./BrandLink";

export default function PublicLayout() {
  const { pathname, hash } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef(null);

  useEffect(() => {
    setExpanded(false);
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);

  return (
    <div className="public-shell" id="page-top">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="site-header" onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          toggle.current.focus();
        }
      }}>
        <BrandLink onClick={() => setExpanded(false)} />
        <button ref={toggle} className="nav-toggle" type="button" aria-expanded={expanded} aria-controls="public-navigation" onClick={() => setExpanded(!expanded)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d={expanded ? "m6 6 12 12M18 6 6 18" : "M3 6h18M3 12h18M3 18h18"} />
          </svg>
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
        <div className="footer-main">
          <BrandLink className="footer-brand" loading="lazy" />
          <nav className="footer-nav" aria-label="Footer navigation">
            <h2>Explore</h2>
            <ul>
              <li><Link to="/about">Our story</Link></li>
              <li><Link to="/menu">Menu &amp; offers</Link></li>
              <li><Link to="/services#journal">Journal</Link></li>
              <li><Link to="/#community-heading">Guest reviews</Link></li>
            </ul>
          </nav>
          <div className="footer-visit">
            <h2>Get in touch</h2>
            <p>Ask about your visit, a group gathering or an event.</p>
            <div className="footer-actions">
              <Link className="button" to="/enquiry">Send an enquiry</Link>
              <Link to="/about#opening-hours">Opening hours</Link>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} Café Rasa</p>
          <a className="footer-top-link" href="#page-top">Back to top<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 14 6-6 6 6" /></svg></a>
        </div>
      </footer>
    </div>
  );
}
