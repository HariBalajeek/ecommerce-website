# Testing handoff

## Environment and data

- Run `npm ci`, `npm run db:local`, and configure `.env` with `MONGODB_URI`, `MONGODB_DB_NAME`, and distinct `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`. Inspect [the environment template](../.env.example) for origins, ports, optional local media and delivery settings.
- Run `npm run db:bootstrap` with bootstrap credentials, then `npm run db:demo` in a designated non-production `demo_` database. For an already bootstrapped non-demo deployment, run `npm run db:seed` to add commerce indexes and new registry keys.
- Run `npm run dev`. Use localhost ports 5173 for storefront, 5174 for admin and 4000 for the API with standard settings. Automated API tests create their own replica sets and must be kept separate from real data.

## Routes and modules

- Admin catalogue and operations routes include `/products`, `/categories`, `/attributes`, `/media-library`, `/inventory`, `/warehouses`, `/customers`, `/orders`, `/returns`, `/suppliers` and `/purchase-orders`.
- Admin business, content and reporting routes include `/settings`, `/shipping`, `/taxes`, `/payments`, `/promotions`, `/page-builder`, `/themes`, `/navigation-menus`, `/pages`, `/blog`, `/reports`, `/automation`, `/tasks` and `/notifications`. Existing staff, role and audit routes remain available.
- Storefront routes include `/`, `/catalogue`, `/products/:slug`, `/categories/:slug`, `/collections/:slug`, `/cart`, `/checkout`, `/orders/:number`, `/account`, `/wishlist`, `/compare`, `/pages/:slug` and `/blog/:slug`.
- Public APIs are under `/api/v1/shop`. Protected business APIs are under `/api/v1/commerce`. [Endpoint summary](API.md)

## Critical journeys

1. Create nested taxonomy, selection attributes, variants, products and stock. Confirm duplicate SKU rejection across base and variant records.
2. Edit theme and homepage. Capture public output before draft save, after draft save, after publish and after restoring and republishing a prior version.
3. Buy an actual variant with a coupon. Exercise guest and registered checkouts, COD, simulated failure/retry, simultaneous checkout attempts for the same stock and safe replays after timeout.
4. Confirm the order is visible in admin, transition to shipment, check tracking as the shopper, then complete delivery, receive a return and reconcile stock and the refund ledger.
5. Compare the resulting ledger totals and dashboard with transaction snapshots. Test limited staff permissions using separate browser sessions. Confirm admin and customer credentials cannot be exchanged.
6. Create an automation rule, trigger it with a matching and nonmatching event, verify an effect and execution record, and verify replays do not create a second effect.

## Security and edge cases

Review concurrent publication and shipping, filesystem media validation, draft or unpublished content exposure, guest proof tampering, idempotency across reload and network failures, coupon limits under concurrency, quantity and price boundaries, soft deletion with live orders, partial refunds and return caps, malicious plain-text content, staff scope after policy change, and index/state drift. Test mobile navigation, builder keyboard controls, forms and accessible error messages.

Core API and browser smoke checks were run with isolated local data. The browser regression suite uses fixtures for authenticated navigation. Supplier receipts, some automation condition/action combinations, all builder section combinations, and live Atlas deployment need expanded coverage. [Known limits and deferred features](KNOWN_ISSUES.md)
