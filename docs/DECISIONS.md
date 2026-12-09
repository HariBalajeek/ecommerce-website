# Technical decisions

## npm workspaces and application boundaries

Use npm workspaces under one lockfile and build each application independently. Share TypeScript and Vite settings, UI source, and HTTP contracts. npm scripts cover orchestration for this repository size.

## Environment and API contract

Keep one root environment template. Derive development origins from the frontend ports and allow explicit overrides across hosts. Use one versioned API prefix and consistent response envelopes. Parse remote data with Zod at each frontend boundary.

## Theme customization

Use Tailwind CSS 4 semantic tokens and shadcn's copy-owned component model. Shared styles and components live in the UI workspace. Individual applications control layout and may override the tokens when they need a distinct theme.

## Database lifecycle

Phase 3 adopts MongoDB Atlas with a pooled Mongoose connection. The PostgreSQL foundation consisted of an empty Prisma datasource, so the switch required no data migration. The API uses explicit relationships, indexes, and replica-set transactions for identity and access changes. CLI seeding initializes database definitions without replacing customized roles or existing users.

The repository pins its application toolchain and versions the npm lockfile. The obsolete Prisma Effect override was removed with Prisma.

## Phase 2 interface architecture

Use Radix Dialog, Dropdown Menu, Tabs, and Tooltip as shared primitives, styled with the existing shadcn-compatible token system. Lucide supplies the line icon set. TanStack Table 8 provides client and controlled server operation modes. React Hook Form and the Zod resolver provide validation and dirty state for the form demo. Playwright runs the Chromium behavior and viewport suite.

Keep preference persistence behind a typed provider. Use browser-local state until an identity and persistence contract exists. Accessible up and down controls handle dashboard reordering with no drag-and-drop dependency. Render dashboard charts with inline SVG and CSS with a text view for the plotted data.

## Phase 3 identity and administrative writes

Use opaque, rotating refresh credentials with separately keyed HMAC digests. A short-lived JWT identifies the account and session; the API derives effective permissions from active role documents on each request. Administrative writes serialize through a lock document and recheck permissions in their transaction before making changes. The bootstrap role and its membership remain protected from administration endpoints.

## Commerce lifecycle and publication

Store monetary amounts as integer minor units. Use bounded integer ratio math for discount allocation and taxes. Checkout re-prices submitted SKU quantities. Confirmation reserves physical stock and shipment consumes the reservation. Failed mock payments retain an order and ledger entry without reserving stock. Cancellation releases reservations. Receiving a physical return restores its eligible allocated units.

Use editioned homepage configurations for publication. The public API renders published sections and only exposes public product information. Media metadata uses stable content-addressed keys, with a local provider implementation. The demo seed is additive, guarded by a dedicated database prefix and disabled in production. It does not implement a reset operation.
