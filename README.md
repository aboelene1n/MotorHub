# MotorHub

A MERN marketplace for buying, selling and renting vehicles. MotorHub keeps its original red/dark identity and provides a separate administration application for platform operations.

## Run locally

Requires Node.js **22.12+** and MongoDB Atlas or an initialized MongoDB replica set. A standalone MongoDB instance does not support the booking transactions.

```powershell
npm run install:all
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Set `MONGO_URI` and the generated `JWT_SECRET` in `backend/.env`. In Atlas, allow your IP and use a database user with access to the MotorHub database. Keep secrets out of the frontend and Git. On an already configured installation, preserve your existing environment files.

```powershell
# Terminal 1, from the project root
npm run backend

# Terminal 2, from the project root
npm run frontend
```

Open **http://localhost:5173**. The API runs on port 5000 and starts only after the database connects. Development uses Node's built-in watch mode; no global Vite or nodemon installation is needed.

## Local use and forwarding ports

Use the same two commands for local browsing and VS Code port forwarding, in separate terminals:

```powershell
npm run backend
npm run frontend
```

`npm run frontend` now builds and serves the compiled app on **5173**. Forward **5173**, and keep both terminals running. Deleting and recreating the VS Code forwarding entry does not require changing the app configuration. `npm run share` is an alias for the same frontend command. The port is strict: if another frontend already owns 5173, startup reports the conflict rather than silently moving to 5174.

The frontend uses relative `/api` requests; `/api`, `/uploads` and `/api-docs` are proxied to the backend on 5000. Cookie-authenticated same-origin browser requests use Fetch Metadata, so a new forwarded hostname works without adding it to CLIENT_URL. Unknown cross-site and sibling-site writes remain blocked. The explicit CLIENT_URL list is retained for intentionally separate frontend/API deployments and older clients; no wildcard tunnel domain is trusted. A tunnel provider may show a one-time Continue screen.

The original Barlow Condensed font weights and the hero poster are served locally, with font attribution retained under `frontend/public/fonts/`. A startup fallback shows a recoverable error after 30 seconds if the app bundle fails, instead of a blank page or endless loader.

For hot-reload coding only, stop the built frontend and use `npm run frontend:dev`. Stop that server and use `npm run frontend` before sharing again. After source edits, restart the normal frontend command to rebuild. Keep `VITE_API_URL=/api` if creating a frontend environment file. The private recovery inbox opens password-reset links on the current site; APP_URL remains the configured canonical URL for messages and SMTP deployments.

## Instructor demo scenario

Set **DEMO_PASSWORD in backend/.env** before running the seed. The command fails clearly before database writes if it is missing. Use at least eight characters; no password is included in source or printed by the seed. Keep local recovery delivery enabled. The seed requires an existing active administrator and never creates an extra one; your current administrator and password are preserved.

```powershell
npm run seed:demo
npm run demo:reset
```

The first command adds the prepared instructor scenario without duplicating it. The second recreates **only its fixed-key records**, refreshing dates, pending decisions and the local Buyer reset link. Run demo:reset immediately before presenting. Both commands use the configured MongoDB connection; tests use isolated temporary databases.

The scenario has **six prepared user accounts plus your existing administrator, 45 listings, eight bookings, six favorites, six enquiry threads, 12 notifications, three reports, three support tickets and one private reset email**. The inventory includes 31 sale cars and 14 rentals, including twelve zero-mileage New-condition sales with different models in each category. Buy has three pages (29 available sales) and Rent has two pages (13 available rentals). Twelve listings have four or five locally bundled photos; all remaining listings have three. The no-photo BMW M2 was removed. Sign in normally using a prepared user email and DEMO_PASSWORD. Use your existing administrator login for the separate admin workspace; its password is not changed by the seed. The seed prints a usable reset URL without printing the password.

To upgrade an existing seeded inventory without resetting user actions, run `npm run seed:demo --prefix backend -- --refresh-inventory`. This updates only scenario-owned listing presentation and hides the twelve exact obsolete inventory entries, preserving their booking history. It also removes the exact retired no-photo M2 and migrates its seeded favorite to the new Sentra; non-scenario activity on that listing prevents cleanup safely.

See [DEMO_WALKTHROUGH.md](DEMO_WALKTHROUGH.md) for the account table, ordered ten-minute presentation, every seeded record, live actions and safety assumptions. [DEMO_INVENTORY.md](DEMO_INVENTORY.md) summarizes the data. Existing accounts, older demo inventory and unkeyed live-created records are not deleted. Role/ID collisions or conflicting non-scenario reservations abort safely. Existing live favorites matching a scenario pair are preserved rather than duplicated.

To update older prepared profile names and email addresses without resetting live statuses or passwords, run `npm run seed:demo --prefix backend -- --refresh-profiles`. This removes the exact extra scenario admin, moves its linked records to the existing administrator, and replaces prepared test wording while retaining live replies and decisions. The legacy garage account becomes Kareem Mansour.

## Screenshots

These screenshots use isolated demonstration accounts and inventory.

![Marketplace and hero video](docs/screenshots/home.png)

![Separate admin workspace](docs/screenshots/admin.png)

![Rental availability calendar](docs/screenshots/availability.png)

![Tracked buyer enquiry](docs/screenshots/enquiry.png)

## What is included

| Area           | Features                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marketplace    | Sale/rental listings, governorate selection, zoomable lightbox, second-photo hover previews, recently viewed history, search, sorting, pagination and optional advanced filters |
| Accounts       | Registration, login, profile editing, password changes and recovery                                                                                                             |
| Rentals        | Reserved-date calendar, requests, owner approval/rejection, automatic expiry/completion, cancellation and approved date changes                                                 |
| Checkout       | Simulated payments, duplicate-click protection, receipts and simulated payment reversals                                                                                        |
| Conversations  | Buyer enquiries, replies, test-drive requests and seller decisions                                                                                                              |
| Updates        | User-scoped notifications, unread count and read controls                                                                                                                       |
| Administration | Independent sidebar/top bar, platform metrics, seven-day activity, inventory, rental oversight, listing review, user suspension, reports, support and private demo mail         |
| Help           | Help/booking rules, contact requests, tracked support replies and About                                                                                                         |
| Presentation   | Responsive layouts, page transitions, reduced-motion support, decorative looping hero video with pause control, 404 and route error screens                                     |

The public navbar contains Home, Buy, Rent and List a Vehicle. Account pages sit inside one user menu. Detailed filter fields exist only on `VehicleFilters.jsx`; `/cars/filters` and `/rentals/filters` are intentional advanced-search pages. Browse pages retain quick search, sorting and applied-filter chips.

The admin application has its own route layout, management tables, search/status filters and in-console listing reviews. It does not display the marketplace header/footer or the member dashboard. `/dashboard` redirects administrators to `/admin`.

## Booking rules

- Pickup must be in the future, return after pickup, and the rental no longer than 365 days. The browser collects local dates/times and submits UTC timestamps.
- Each started 24-hour period counts as one day. Totals are calculated by the server.
- Pending requests hold their dates for up to 24 hours, or until pickup if sooner. Expired requests stop blocking availability. The backend settles expiry/completion on booking actions and once a minute while running.
- Renters can cancel upcoming pending/confirmed rentals. Owners can cancel upcoming confirmed rentals. Started rentals cannot be cancelled or rescheduled in this flow.
- Renters can propose new dates for upcoming confirmed rentals. The original dates stay reserved until owner approval. Proposed dates are checked again at approval and are not guaranteed in advance.
- Proposals expire at 24 hours, original pickup or proposed pickup, whichever is earliest. The original daily rate is preserved.
- Cancelling a paid rental reverses its simulated payment. A price-changing reschedule moves the old receipt into reversed payment history and requires a new demo checkout.
- Vehicle-document transaction locks serialize overlapping booking and listing changes. Consecutive rentals may meet at the same timestamp.

**All payments are demonstrations. No card details or real money are involved. Sample prices and sample vehicles are not real offers.**

## Password recovery: local demo inbox

This project deliberately uses **local demo mail**, as selected for the university demonstration. It does not send password-reset messages to an external email account. The Recovery page explains this before submission.

1. Choose Forgot password on the login page and request a reset.
2. Sign in as an administrator and open **Recovery inbox** in the admin sidebar.
3. Open the reset link and set a new password. Links expire in 30 minutes and work once.

Only token hashes are stored on accounts. Reset links are kept privately in `backend/.mailbox/`. A successful reset revokes previous sessions. Known and unknown emails receive the same public acknowledgement. Registration also returns the same acknowledgement for new and existing emails; users then sign in explicitly.

SMTP remains optional. To enable it, set `MAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` and `APP_URL`. Real SMTP delivery has not been tested. Production without mail configuration disables delivery rather than creating a demo inbox.

## Security and uploads

- Passwords are bcrypt hashes, not reversible encryption. New/change/reset passwords require at least **8 characters**, with a 72-byte maximum. Existing shorter passwords remain usable at login so existing accounts are not locked out; change them from Account settings.
- Browser sessions use an **httpOnly**, `SameSite=Lax` cookie; production cookies are `Secure`. The frontend does not save JWTs in localStorage. Origin checks protect cookie-authenticated writes, CORS permits configured client origins, and logout clears the cookie. Bearer tokens remain supported for API clients/tests.
- Deploy frontend and API on the same site with HTTPS. Set `CLIENT_URL` and `APP_URL` to the correct application origin. Set `TRUST_PROXY` to the actual trusted proxy CIDR/address or known hop count. The local default trusts loopback only; do not blindly trust arbitrary forwarded headers. See [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/).
- Helmet adds response security headers. Rate limits distinguish sign-in, registration, recovery and uploads; failed login limits are scoped by email and IP, with a broader abuse ceiling.
- Anonymous listing responses contain the seller's name without email/phone. Signed-in detail views can show contact details.
- Uploads accept validated PNG/JPEG/WebP files up to 5 MB each, with at most eight photos on a listing. Each user has a 40-file/100 MB quota and 20 upload attempts per 15 minutes. Quota reservations are transactional.
- Upload ownership is checked before attaching photos. Removed/deleted listing photos are deleted when no listing references them. Discarded editor uploads are removed; unattached files older than 24 hours are swept hourly and at startup. Tests use temporary upload directories. The distributed `backend/uploads/` contains only `.gitkeep`.
- Admin actions require the current database admin role. Public registration cannot create an administrator. Suspension revokes sessions; hidden listings require admin republication.

Before submitting, rotate any Atlas password that was previously shared using **Atlas → Database Access → Edit user** and update local `MONGO_URI`. The local JWT signing key has been rotated during this cleanup; Atlas password rotation requires the Atlas account owner. Environment files, private logins, reset mail and runtime uploads are excluded from distributed ZIPs.

## Checks

```powershell
npm test
npm run lint
npm run format:check
npm run build
```

Backend tests use disposable MongoDB replica sets and never use your live Atlas database. On first run the test library downloads a MongoDB binary. Frontend tests use Vitest and React Testing Library, covering admin/member login routing and accessible failure feedback. Real-database browser workflows also exercise public/member/admin routes, cookie persistence/logout, uploads, calendar/enquiries, moderation, recovery and responsive layouts.

ESLint covers React/JSX and hooks rules, and Prettier formats both projects. Environment configuration is validated before the database connection or API startup, with field-specific errors that do not print secret values. The UI uses plain CSS; Tailwind has been removed. Admin pages are lazy-loaded into separate JavaScript chunks.

## Project layout

```text
backend/    Express routes, controllers, models, transaction helpers and integration tests
frontend/   React pages, shared components, CSS, Vitest tests and static media
shared/     Canonical governorates and legacy city aliases
.github/    GitHub Actions test/build workflow
docs/       Four screenshots for this README
```

Photo attribution is in `PHOTO_CREDITS.md`. The fourteen-second silent hero MP4 is actual licensed driving footage by Ojyrai Films, with a poster frame from that video. It respects reduced-motion/data-saver preferences and includes a pause button. `DEMO_INVENTORY.md` describes the sample data.

Guest contact requests are stored for admin review; guest replies require separate delivery. Signed-in support replies are tracked in the app. Real payments, insurance, identity checks, multi-server rate-limit storage, production load testing and external SMTP delivery remain outside this university demonstration.

## Marketplace browsing additions

- The listing editor and advanced filters use the same 27-governorate dropdown. New listings store a canonical governorate. Known legacy locations such as New Cairo, Maadi and Sheikh Zayed remain discoverable under Cairo or Giza; the old location text is preserved on existing records. An unknown legacy location must be corrected by its owner when editing.
- Click the large details photo to open the lightbox. Use arrows/thumbnails, +/− buttons or keys, reset zoom, drag while zoomed, and Escape to close. Focus returns to the opening button. A listing needs multiple photos for arrows and second-photo hover preview to appear.
- Recently viewed history stores up to 12 unique vehicle IDs and visit timestamps in this browser's localStorage. It stores no seller contact information. The Home row reloads available vehicle details and has a Clear history action. Blocked browser storage does not prevent viewing vehicles.
- Both browser Back and the details Back to cars/rentals link retain search, governorate, sorting and page number. Scroll position is restored after the results load; manual user scrolling interrupts restoration.
- Reduced-motion preferences disable component transitions, CSS animations, view transitions and smooth scripted scrolling; the hero uses its poster instead of autoplaying. Users can pause the video independently.

## API documentation

Open **http://localhost:5000/api-docs/** for Swagger UI, or **http://localhost:5173/api-docs/** through the development proxy. The machine-readable specification is at `/api-docs/openapi.json`.

The OpenAPI 3 document includes authentication, vehicles, governorate filters, rentals/availability, simulated checkout, favorites, notifications, enquiries, reports, support, uploads and administrator endpoints. Cookie and bearer authentication are documented; use your own account to exercise protected operations. State-changing “Try it out” actions affect the connected database, just like the app. Demo payments remain simulated.

The docs and scripts are served locally, without an external specification validator. For separately hosted production docs, configure a trusted `API_DOCS_ORIGIN`; the Compose and local development origins already work.

## Docker Compose

Requires Docker Desktop/Engine with Compose v2. From the project root, copy the root `.env.example` to `.env`, replace JWT_SECRET with a new random value, and run:

```powershell
docker compose up --build -d
```

Open **http://localhost:8080**; Swagger is at **http://localhost:8080/api-docs/**. Nginx serves the frontend and proxies `/api`, `/uploads` and `/api-docs` to the backend. MongoDB initializes a single-node replica set and the backend waits for its healthy state. Health checks gate frontend startup.

This is a **local HTTP demonstration stack**, using its own MongoDB database rather than your Atlas database. MongoDB and the backend are not exposed as host ports. The local stack intentionally uses development cookie settings; use HTTPS and appropriate production configuration before hosting it publicly. Named volumes retain the database, uploads, demo mail and bootstrap credentials across container recreation.

```powershell
docker compose exec backend npm run seed:demo
docker compose exec backend npm run admin:demo
docker compose exec backend cat /app/private/.demo-admin.json
docker compose down
```

The last command stops the stack without deleting its named volumes. The scenario seed requires DEMO_PASSWORD in the backend process environment; a host backend/.env is intentionally not baked into the Docker image. For the instructor script, the direct npm workflow reads backend/.env automatically. Supply that variable securely when using a container. The admin:demo bootstrap helper reuses an existing administrator without changing credentials and only creates an account when no administrator exists.

The Compose document is validated against the official Compose JSON schema. Docker was not installed in the development environment, so container builds/startup were not executed here.

## GitHub Actions

`.github/workflows/ci.yml` runs on pushes and pull requests. It installs Node 22 and locked dependencies, caches npm/MongoDB test binaries, then runs `npm test`, `npm run lint` and `npm run build`. Tests create temporary replica sets and need no Atlas or payment secrets. The workflow file is ready for the repository; no remote GitHub Actions run is claimed from this local workspace.

## Vercel deployment

The root `vercel.json` deploys the Express backend and Vite frontend as two services
on one domain. `/api`, `/uploads`, and `/api-docs` route to Express. Other routes
serve the React application, including direct links to account and vehicle pages.

Configure `MONGO_URI` (Atlas or a replica set), a new random `JWT_SECRET` of at least
32 characters, `NODE_ENV=production`, `CLIENT_URL` and `APP_URL` using the deployed
HTTPS origin, `TRUST_PROXY=1`, and `MAIL_MODE=demo` for the university demonstration.
Set `UPLOAD_STORAGE=mongodb` and `MAIL_STORAGE=mongodb`. The listing form accepts
photos up to 5 MB and optimizes large files before upload to fit the hosting request limit.
Do not prefix database credentials or signing secrets with `VITE_`.

On Vercel, photo contents and the private demo reset inbox persist in MongoDB.
Local npm and Docker runs retain filesystem storage by default. Demo email records
expire after 24 hours; the inbox remains administrator-only. Booking lifecycle
updates run when booking, dashboard, and admin endpoints are requested, using the
existing transactional checks; an always-running background timer is not required.
The hosted entrypoint reuses its database connection and does not start local timers.
Existing local upload records need their files copied into MongoDB once before hosting.
Neither deployment nor application startup seeds or resets the existing database.
