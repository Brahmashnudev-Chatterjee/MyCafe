import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import EyePasswordInput from "../components/EyePasswordInput";
import { useAuth } from "../context/AuthContext";
import cafeRasaLogo from "../../../logo.png";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", phone: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await register(form);
      navigate("/user/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="auth-page" aria-labelledby="register-page-title">
      <Link className="auth-brand" to="/">
        <img src={cafeRasaLogo} alt="" />
        <span>Café Rasa</span>
      </Link>
      <section className="auth-card" aria-labelledby="register-page-title">
        <header className="auth-card-heading">
          <h1 id="register-page-title">Create your account</h1>
          <p>Order at your table and keep track of bills and rewards.</p>
        </header>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="register-name">
            Name
            <input id="register-name" autoComplete="name" value={form.name} onChange={update("name")} required />
          </label>
          <label htmlFor="register-phone">
            Phone number
            <input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={update("phone")}
              required
            />
          </label>
          <label htmlFor="register-email">
            Email address
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={update("email")}
              required
            />
          </label>
          <EyePasswordInput
            label="Password"
            autoComplete="new-password"
            value={form.password}
            onChange={update("password")}
            required
          />
          <EyePasswordInput
            label="Confirm Password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={update("confirmPassword")}
            required
          />
          <button className="auth-submit" type="submit">Register</button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
