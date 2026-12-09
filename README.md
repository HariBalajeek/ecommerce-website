# E-commerce Website

This npm monorepo contains a customer storefront, an administration frontend, and a versioned Express API. The storefront supports catalogue browsing, customer accounts and checkout. The admin manages inventory, orders, store content and reporting.

## Get started

Install Node.js 24, npm 11, and Git. The API uses a MongoDB replica set for transactions. Run the bundled local development launcher or configure an existing Atlas cluster.

From the repository root:

```sh
npm ci
cp -n .env.example .env
npm run db:local
```

- Storefront at [localhost:5173](http://localhost:5173)
- Administration at [localhost:5174](http://localhost:5174)
- API health at [localhost:4000/api/v1/health](http://localhost:4000/api/v1/health)

Run `npm run dev:storefront`, `npm run dev:admin`, or `npm run dev:api` to start an application individually. Run `npm run verify:health` while all three are running to check both pages, origin headers, and the health response.

Change `STOREFRONT_PORT`, `ADMIN_PORT`, and `API_PORT` in the root `.env`. The default API URL and CORS origins follow those ports. For different hostnames or a hosted API, set `VITE_API_BASE_URL` to the full API base ending in `/api/v1` and `CORS_ORIGINS` to a comma-separated list of frontend origins. Restart the servers after changing settings. Vite embeds the public API URL at build time. Keep credentials in server-side environment variables.

## MongoDB and administrator setup

1. In Atlas, open your cluster and select **Connect → Drivers → Node.js**. Create a database user with access to the application database and add the app host's IP to the project access list. Use the Atlas-provided URI with its password URL-encoded. [Atlas connection guide](https://www.mongodb.com/docs/atlas/driver-connection/)
2. Set `MONGODB_URI` and `MONGODB_DB_NAME` in the root `.env`. Generate two distinct values with `openssl rand -hex 32` and assign them to `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Keep the values in local or deployment secret storage.
3. Supply the first administrator credentials through environment variables for a single bootstrap run. Use hidden input or a secret manager. The shell example works in zsh and avoids putting the password in shell history.

```zsh
read "BOOTSTRAP_ADMIN_EMAIL?Administrator email: "
read -s "BOOTSTRAP_ADMIN_PASSWORD?Administrator password: "
echo
BOOTSTRAP_ADMIN_EMAIL="$BOOTSTRAP_ADMIN_EMAIL" \
  BOOTSTRAP_ADMIN_PASSWORD="$BOOTSTRAP_ADMIN_PASSWORD" npm run db:bootstrap
unset BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
```

Bootstrap prepares indexes, seeds the registry and default roles, and creates the initial Super Administrator. Run `npm run db:seed` to prepare or update indexes and built-in definitions independently. Start the apps and open [admin sign-in](http://localhost:5174/login). Check [readiness](http://localhost:4000/api/v1/ready) for database connectivity. Liveness and the storefront shell remain available during database setup.

Set `DEVELOPMENT_MAIL_DIR=../../.dev-mail` to capture invitation and password reset messages privately in development. Open a captured URL locally to complete the flow. Unset it to disable development delivery. See [database setup](docs/DATABASE.md) and [security operations](docs/SECURITY.md).

## Development commands

- `npm run build` creates output in each application's `dist/` directory.
- `npm run start:api` runs the compiled Express API after building.
- `npm run typecheck` checks all three applications and their imported shared source.
- `npm run lint` runs ESLint.
- `npm run format` writes formatted files. `npm run format:check` checks them.

The frontend builds are static assets. A host serving either build should route browser navigation paths to its `index.html`.

## Shared UI

Both applications use shared tokens in `packages/ui/src/styles.css`. Preview where shadcn would generate a shared component before adding it:

```sh
npx shadcn@4.24.1 add button --dry-run --cwd apps/storefront
```

## Admin and storefront preview

After signing in, open the admin dashboard at [localhost:5174](http://localhost:5174). Use Ctrl+K or Cmd+K to navigate. Open [Appearance](http://localhost:5174/settings/appearance) to adjust local preferences. The [table demo](http://localhost:5174/demos/table), [form demo](http://localhost:5174/demos/form), and development-only [showcase](http://localhost:5174/dev/components) illustrate the shared controls with sample data.

Install the Chromium test browser once with `npx playwright install chromium`. Run `npm run test:ui` to launch isolated development servers and exercise the interface with browser fixtures. Run `npm run test:api` for integration tests against an automatically provisioned disposable loopback MongoDB replica set. Its first run may download a MongoDB test binary. Run `npm run test:e2e` for the live Chromium walkthrough using a separately seeded disposable replica set and temporary media directory. See the [QA coverage and results](docs/QA_REPORT.md) and [demo readiness gate](docs/DEMO_READINESS.md).

## Project documentation

- [Project vision](docs/PROJECT_VISION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Progress and verification](docs/PROGRESS.md)
- [Technical decisions](docs/DECISIONS.md)

- [Design system](docs/DESIGN_SYSTEM.md)
- [UI architecture](docs/UI_ARCHITECTURE.md)
- [Reusable components](docs/COMPONENTS.md)

- [Database](docs/DATABASE.md)
- [Authentication](docs/AUTHENTICATION.md)
- [Roles and permissions](docs/RBAC.md)
- [Security](docs/SECURITY.md)
- [API reference](docs/API.md)

## Seeded local demo

Keep the local replica-set process running in its own terminal. Set the following values in `.env` and generate two distinct token secrets using `openssl rand -hex 32`.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27028/?replicaSet=commerceLocal
MONGODB_DB_NAME=demo_commerce
DEMO_INDUSTRY=fashion
```

Use the bootstrap instructions above to create your administrator. Run `npm run db:demo`, then `npm run dev`. The seed inserts fictional commerce records and illustrative local PNGs into a designated demonstration database. It is disabled in production and refuses to initialize a demo over existing commerce data. The MongoDB launcher persists local data under `.commerce-local/` and listens only on loopback. The first launch may download a MongoDB binary.

- [Demonstration walkthrough](docs/DEMO_GUIDE.md)
- [Feature status](docs/FEATURES.md)
- [Known limitations](docs/KNOWN_ISSUES.md)
- [Testing handoff](docs/TESTING_HANDOFF.md)
