import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import EyePasswordInput from "../components/EyePasswordInput";
import { useAuth } from "../context/AuthContext";
import cafeRasaLogo from "../../../logo.png";

export default function Login() {
  const { login, setupAdminMfa, verifyAdminMfa } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState("");

  function finishSignIn(user) {
    const target = user.role === "admin" ? "/admin/dashboard"
      : location.state?.from?.pathname === "/user/menu" ? "/user/menu" : "/user/dashboard";
    navigate(target, { replace: true });
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      const result = await login({ email, password });
      if (result.mfaSetupRequired || result.mfaRequired) {
        setChallenge({
          token: result.challengeToken,
          mode: result.mfaSetupRequired ? "setup" : "verify",
          secret: result.secret,
          totpUri: result.totpUri
        });
        return;
      }
      finishSignIn(result.user);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitMfa(event) {
    event.preventDefault();
    setError("");
    try {
      const completeChallenge = { challengeToken: challenge.token, code };
      const user = challenge.mode === "setup"
        ? await setupAdminMfa(completeChallenge)
        : await verifyAdminMfa(completeChallenge);
      finishSignIn(user);
    } catch (err) {
      setError(err.message);
    }
  }

  function cancelMfa() {
    setChallenge(null);
    setCode("");
    setError("");
  }

  return (
    <main className="auth-page" aria-labelledby="login-page-title">
      <Link className="auth-brand" to="/">
        <img src={cafeRasaLogo} alt="" />
        <span>Café Rasa</span>
      </Link>
      <section className="auth-card" aria-labelledby="login-page-title">
        <header className="auth-card-heading">
          <h1 id="login-page-title">{challenge ? "Verify your sign-in" : "Sign in to Café Rasa"}</h1>
        </header>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {challenge ? (
          <form className="auth-form" onSubmit={submitMfa}>
            {challenge.mode === "setup" && (
              <div className="auth-secret-help">
                <p>Scan this QR code or add the manual key to your authenticator app, then enter its six-digit code.</p>
                <MfaQr uri={challenge.totpUri} />
                <code className="auth-secret">{challenge.secret}</code>
              </div>
            )}
            <label htmlFor="authenticator-code">
              Authenticator code
              <input
                id="authenticator-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </label>
            <button className="auth-submit" type="submit">
              {challenge.mode === "setup" ? "Enable MFA and sign in" : "Verify and sign in"}
            </button>
            <button className="auth-button-secondary" type="button" onClick={cancelMfa}>Back to login</button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="login-email">
              Email address
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <EyePasswordInput
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button className="auth-submit" type="submit">Login</button>
          </form>
        )}
        {!challenge && (
          <p className="auth-switch">New to Café Rasa? <Link to="/register">Create an account</Link></p>
        )}
      </section>
    </main>
  );
}

function MfaQr({ uri }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    let active = true;
    if (!uri) return undefined;
    QRCode.toDataURL(uri, { width: 220, margin: 1, color: { dark: "#221940", light: "#ffffff" } })
      .then((result) => { if (active) setSource(result); })
      .catch(() => { if (active) setSource(""); });
    return () => { active = false; };
  }, [uri]);
  return source ? <img className="mfa-qr" src={source} alt="Scan this QR code with your authenticator app" /> : <p>Preparing secure QR code…</p>;
}
