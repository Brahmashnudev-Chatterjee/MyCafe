# Café Rasa

## Implemented phases

- **Phase 1:** MERN foundation, authentication, route guards and test setup.
- **Phase 2:** Café Rasa public portal, brand identity, blogs, reviews preview and enquiry form.
- **Phase 3:** Menu, offers, recipe inventory, table checkout and live kitchen queue.
- **Phase 4:** Consolidated billing, demo payment, PDF invoices, rewards and interactive reviews.
- **Phase 5:** Admin KPIs/EDA, role and user management, expenses/payroll, Blog CMS and enquiry inbox.

AI/Pinecone features are excluded.

Admin pages are under `/admin`: `dashboard`, `analytics`, `users`, `menu`, `kitchen`, `billing`, `expenses`, `offers`, `blogs` and `enquiries`.

## Design system

The public site, customer portal and admin portal share the theme in [`client/src/styles.css`](client/src/styles.css).

| Color | Hex | Use |
| --- | --- | --- |
| Deep indigo | `#221940` | Navigation, primary buttons, chart revenue and menu sales |
| Vivid lime | `#94C514` | Secondary buttons, selected states, notification badges, chart expenditure and offer sales |

Primary buttons use white text. Lime controls use deep indigo text. Warnings and errors have distinct colors.

## Local prerequisites

- Node.js 22.12+, 24.x, or 26+
- MongoDB running locally on `127.0.0.1:27017`
- npm 10 or newer

## Setup

```powershell
cd D:\MyCafe
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

For a new install, replace the JWT placeholders in `server\.env` and generate three
independent 32-byte values. Use the first two as the JWT secrets and the third as the
64-hex-character `MFA_ENCRYPTION_KEY`. For an existing install, keep the current JWT
secrets and generate only a new, distinct MFA key:

```powershell
$rng = New-Object Security.Cryptography.RNGCryptoServiceProvider
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
$rng.Dispose()
[BitConverter]::ToString($bytes).Replace("-", "")
```

Run the snippet separately for each value you need; do not reuse a secret.

Run the one-time first-admin bootstrap from an interactive terminal. It prompts for the
password without echoing it, requires an authenticator code to confirm setup, and prints
the provisioning secret once:

```powershell
npm run bootstrap-admin
```

Admin accounts must use a TOTP authenticator. Admins promoted through the admin portal
will be required to enroll MFA at their next password sign-in.
If an admin loses their authenticator, an operator with database access can revoke that
admin's sessions and require re-enrollment:

```powershell
npm run reset-admin-mfa
```

Start the app after setting the environment values and bootstrapping (or confirming an
existing admin account):

```powershell
npm run dev
```

Or run the server and client in separate terminals:

```powershell
npm run dev -w server
npm run dev -w client
```

## Tests

```powershell
npm test
npm run test:e2e --workspace client -- --reporter=list
npm run build --workspace client
npm run test:perf --workspace client -- --reporter=list
npm audit --workspaces
```

The browser suite covers Chromium, Firefox and WebKit at four viewport sizes and includes
the axe WCAG 2.1 AA audit. The performance command runs the built production preview in
Chromium at desktop and mobile sizes and reports FCP, LCP, CLS, navigation timings and
transferred bytes without CPU/network throttling.

To rerun the theme, responsive layout, keyboard navigation and axe checks at 1920px and 390px in Chromium:

```powershell
npm run test:e2e --workspace client -- e2e/responsive.spec.js --project=chromium-desktop-1920 --project=chromium-mobile-390 --grep 'routes fit|indigo and lime theme|portal dialogs' --reporter=list
```

The production client build and all 10 checks in this focused run passed for the indigo and lime update.
