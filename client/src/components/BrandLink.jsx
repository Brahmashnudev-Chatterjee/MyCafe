import { Link } from "react-router-dom";
import logo from "../assets/cafe-rasa-logo.webp";

export default function BrandLink({ to = "/", className = "brand", loading, onClick }) {
  return (
    <Link className={`brand-link ${className}`} to={to} aria-label="Café Rasa" onClick={onClick}>
      <img src={logo} alt="" width="600" height="400" loading={loading} decoding="async" />
    </Link>
  );
}
