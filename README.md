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

The Luxury Dark Heritage Café design applies to the public site, sign-in and registration, and both portals. The visual reference is [`REF.png`](REF.png). The exact palette, typography and spacing tokens are in [`client/src/styles.css`](client/src/styles.css).

| Color | Hex | Use |
| --- | --- | --- |
| Charcoal | `#131417` | Page backgrounds and text on gold controls |
| Soft charcoal | `#1B1D22` / `#17191D` / `#202126` | Secondary areas, navigation, and cards |
| Antique gold | `#D4AD70` / `#E8C58D` | Primary buttons, selected states, focus, and chart revenue |
| Ivory | `#F4EFE6` | Main text on dark surfaces |
| Bronze and teal | `#927043` / `#087F80` | Borders and secondary chart series |

Cormorant Garamond is used for the wordmark and section headings, Playfair Display for page titles, Lora for editorial copy, Poppins for controls, and Inter for portal data. Great Vibes is reserved for the hero tagline. The layout uses a 1280px content maximum, fine borders, and 2–6px corner radii on controls and panels. CSS motion respects the device’s reduced-motion preference.

The hero uses the supplied dark background as a decorative WebP layer. The shared brand link and favicon use optimized copies of the supplied [`logo.png`](logo.png). The two illustrative photos are by [Lisa Fotios](https://www.pexels.com/photo/coffee-shop-1833769/) and [Musa Ortaç](https://www.pexels.com/photo/cozy-cafe-corner-with-ambient-lighting-33039446/). Menu highlights, gallery images, reviews, offers and journal entries use published API data.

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
npm run test:e2e --workspace client -- e2e/responsive.spec.js --project=chromium-desktop-1920 --project=chromium-laptop-1366 --project=chromium-tablet-768 --project=chromium-mobile-390 --grep 'routes fit|heritage theme|portal dialogs' --reporter=list
```

The responsive suite checks all existing public, customer, and admin routes. It covers the 360px, 390px, 768px, 1024px, 1440px, and 1920px design widths, plus existing 320px and 1366px coverage. Axe scans run on the desktop and phone route matrices and in the relevant dialog checks.

## Deploy Café Rasa on Render

The [Render Blueprint](render.yaml) runs the React site, Express API, and Socket.IO on one Free web service in Singapore. It uses your existing MongoDB Atlas cluster. Serving the site and API from one HTTPS origin lets the existing session cookies work. [Render Blueprints](https://render.com/docs/infrastructure-as-code)

1. Commit and push the deployment files to GitHub. In Render, select **New → Blueprint**, connect **MyCafe**, and select `main`.
2. Enter your Atlas connection string as `MONGODB_URI`. For a new database, generate an MFA encryption key with the command below and enter it as `MFA_ENCRYPTION_KEY`. If the database already contains enrolled admins, use the key that encrypted their MFA secrets. The Blueprint generates the two JWT secrets on the first deploy.
3. Open the web service in Render and copy the ranges under **Connect → Outbound** into your Atlas IP access list. After Atlas saves the ranges, select **Manual Deploy → Deploy latest commit** if the first deploy could not reach the database. [Render outbound IPs](https://render.com/docs/outbound-ip-addresses)
4. Open the Render HTTPS URL for the site. Append `/api/v1/health` to confirm it returns `{"status":"ok"}`.

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

To reuse an existing Render service, leave its root directory blank and use `npm ci --include=dev && npm run build --workspace client` for the build and `npm run start --workspace server` for the start command. Set `SERVE_CLIENT=true`, `NODE_ENV=production`, and the database and authentication variables. `CLIENT_URL` defaults to the service's Render URL. If you previously set `CLIENT_URL` or `VITE_API_URL`, update them to the Render origin and its `/api/v1` base, respectively, or remove them to use the defaults.

For a fresh cloud database, use `npm run bootstrap-admin` in a private local terminal with your Atlas URI and the same MFA key as Render. The terminal also needs the JWT secrets and, in production mode, the site's HTTPS `CLIENT_URL`. Allow your current IP in Atlas before running the script. The [local setup instructions](#setup) describe the authenticator prompt.

Render deploys from the connected Git branch. The version-tag workflow below publishes a separate GitHub Release.

## GitHub Actions CI/CD

The [CI/CD workflow](.github/workflows/ci.yml) runs on pull requests, pushes to `main`, version tags such as `v1.0.0`, and manual runs from the **Actions** tab. It runs the API tests, production client build, and dependency audit on Node.js 24. Playwright and axe checks run on Chromium, Firefox, and WebKit with a fresh MongoDB service for each browser job. The Chromium job also runs the production preview performance checks. Failed browser runs attach Playwright traces when available.

To publish a version, add the `PRODUCTION_API_URL` repository variable under **Settings → Secrets and variables → Actions → Variables**. Use the public HTTPS API base ending in `/api/v1`, for example `https://api.example.com/api/v1`. Vite embeds this URL in the frontend build. CI uses its own temporary JWT and MFA values, so production server secrets belong on the API host. [GitHub Actions configuration variables](https://docs.github.com/en/actions/reference/workflows-and-actions/variables)

Tag the commit you want to release and push the tag:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

After all checks pass, the workflow publishes a GitHub Release with `cafe-rasa-client.tar.gz` and GitHub's source archives for the tag. Extract the frontend archive on your web host and configure SPA fallback to `index.html`. Run the API from the tagged source with `npm ci --omit=dev` and `npm run start --workspace server`. Configure MongoDB, JWT and MFA keys, and `CLIENT_URL` on the API host. Serve the frontend and API over HTTPS on the same site so session cookies work. GitHub Releases is the delivery destination for this workflow. [GitHub CLI release command](https://cli.github.com/manual/gh_release_create)
