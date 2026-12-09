# Architecture

```text
ecommerce-website/
├── apps/
│   ├── admin/             React administration application
│   ├── storefront/        React customer application
│   └── api/
│       └── src/
│           ├── config/    Environment validation
│           ├── middleware/ HTTP error handling
│           ├── database/ Mongoose models and pooled connection
│           ├── modules/   Authentication, accounts and administration
│           ├── cli/       Database seeding and administrator bootstrap
│           ├── routes/    Versioned API routers
│           ├── shared/    API envelopes
│           ├── utils/     Reserved for API-specific utilities
│           ├── app.ts    Express setup
│           └── server.ts  HTTP lifecycle
├── packages/
│   ├── config/           Shared Vite and TypeScript settings
│   ├── types/            API contract types
│   ├── ui/               Theme CSS, shared UI, and shadcn configuration
│   └── validation/       Runtime API contract schemas
├── docs/
└── scripts/              Local HTTP smoke check
```

The two React applications own their route trees and TanStack Query clients. The admin uses nested data-router routes and shared UI primitives for its shell and demos. See [UI architecture](UI_ARCHITECTURE.md) for route and preference details. Each reads the API URL from public Vite settings, requests the versioned health route, validates the response, and shows the connection status. Tailwind consumes a shared token stylesheet and scans shared component source. The shadcn workspace configuration points shared component imports and utilities to `packages/ui`.

The API builds with TypeScript's Node ESM settings. Express assembles Helmet, request logging, CORS, bounded JSON parsing, the versioned router, and centralized error handling. Success responses contain `success: true` and `data`. Errors contain `success: false` and an `error` object with `code` and `message`. Server shutdown stops accepting connections and gives active requests up to ten seconds to drain.

The health route reports HTTP liveness and database state. The readiness route pings MongoDB. A single Mongoose pool serves the API, and the server drains HTTP requests before disconnecting. Identity and RBAC mutations use transactions on a replica set. See [database architecture](DATABASE.md), [authentication](AUTHENTICATION.md), and the [API reference](API.md).

## Commerce implementation

Express mounts commerce services under the existing API version. Public shop reads use explicit serialization and published content. Customer cookie sessions are separate from bearer-authenticated staff sessions. The protected commerce router uses the Phase 3 authentication and permission middleware.

The SKU registry links the catalogue to warehouse stock. Order creation, coupon claims, payment records, reservations, shipment deductions and return receipts use MongoDB transactions. A storefront quote always recalculates source prices, discounts, shipping and taxes. Order snapshots preserve those amounts and product details. Builder drafts and published revisions use separate fields and optimistic draft versioning. Themes apply runtime CSS variables to the storefront and its preview, independently of account appearance.
