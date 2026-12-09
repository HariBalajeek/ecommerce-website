# Implementation state

## Architecture

- The original workspaces, Phase 3 admin authentication and session model, navigation, role enforcement, shared UI, and dashboard layout remain in use.
- `apps/api/src/modules/commerce` contains bounded Zod contracts, Mongoose collections, protected commerce endpoints, public shop endpoints and transaction services. `apps/api/src/cli/demo.ts` seeds a designated local or Atlas demo database.
- `apps/admin/src/pages/commerce` contains administration screens. `apps/storefront/src/shop` contains catalogue, cart, checkout and account UI. The shared section renderer is `packages/ui/src/components/shop-sections.tsx`. Shared commerce response types are in `packages/types/commerce.ts`.

## Completed baseline

- Catalogue and variant CRUD, nested taxonomy, unique SKU registry, reusable media, stock counters/movements, purchases and warehouse operations.
- Separate customer sessions, public catalogue, profiles, cart, guest and registered checkout, promotions, mock payments/retry, orders, tracking, returns and refund ledger.
- Multi-section homepage builder with separate drafts and versioned publication, branding, basic CMS and menus.
- Live MongoDB dashboard and reports, restricted automation rules and tasks, business settings, seeded demo data and local replica-set launcher.

## Decisions and dependencies

- Money is integer minor units. Confirmation reserves stock; shipment consumes it; cancellation releases reservations. Payment failure creates an order and ledger entry without reserving stock.
- MongoDB transactions require a replica set. Re-run `npm run db:seed` for existing installations to add commerce collections/indexes and role permissions. No paid service or new external credentials are required to run a local demo.
- The demo seed requires a non-production `demo_` database. It is additive and provides no reset command. Media is content-addressed and resolved through a local adapter.

## Verification and remaining work

Nine API integration tests and thirteen Chromium regression tests passed. A seeded browser smoke checked publication, mobile coupon checkout, fulfilment, guest tracking and real dashboard data. Seed repeatability and local database persistence were verified. Builds, lint, type checks, formatting and API health passed.

Atlas connectivity, full security review, more browser/device coverage, digital delivery, full-fidelity CSV, rich-text controls, saved views and advanced segmentation remain pending. See [testing handoff](TESTING_HANDOFF.md) for the next checks.
