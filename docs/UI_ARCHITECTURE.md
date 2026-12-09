# UI architecture

## Ownership and routes

`packages/ui/src/components` contains shared page primitives, field controls, overlays, and the generic table. The admin owns the shell, route configuration, dashboard widgets, sample fixtures, and appearance preferences. The storefront owns its header, minimal navigation, footer, and branding overrides. The backend health API remains the single live admin status signal.

Admin routes are nested under `AdminShell`. React Router's data router allows pending form navigation to be blocked. The example form and table use lazy route bundles. The component showcase at `/dev/components` is registered and bundled only in development.

| Area           | Routes                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace      | `/`, `/activity`                                                                                                                       |
| Commerce       | `/products`, `/categories`, `/collections`, `/brands`, `/attributes`, `/inventory`, `/warehouses`, `/orders`, `/returns`, `/customers` |
| Marketing      | `/discounts`, `/coupons`, `/campaigns`, `/promotions`                                                                                  |
| Storefront     | `/page-builder`, `/themes`, `/navigation-menus`, `/pages`, `/blog`, `/media-library`                                                   |
| Operations     | `/payments`, `/shipping`, `/taxes`, `/suppliers`, `/purchase-orders`                                                                   |
| Intelligence   | `/analytics`, `/reports`, `/automation`                                                                                                |
| Administration | `/staff`, `/access`, `/audit-logs`, `/notifications`, `/settings`, `/settings/appearance`                                              |
| Examples       | `/demos/table`, `/demos/form`, `/dev/components` (development)                                                                         |

The dashboard, appearance settings, staff, roles, audit logs, and demos are interactive. Other module routes show their implementation status. The account and security pages are at `/account` and `/account/security`. Public admin entry points are `/login`, `/forgot-password`, `/reset-password`, and `/accept-invitation`.

## Navigation

Edit `apps/admin/src/shell/navigation.ts` to add a group or route. Each entry carries a path, label, icon, order, and parent metadata derived from its owning group. Entries can specify `requiredPermissions`, `featureFlag`, `visible`, and `badge`. `discoverNavigation` can use a supplied UI context to determine discoverability. Protected routes and backend authorization are enforced independently. The client passes effective permissions from the account session. Feature-flag evaluation remains an integration point. Sidebar, breadcrumbs, route registration, and palette discovery use the same navigation data.

The command palette accepts additional commands with an ID, label, category, and callback. Search matches local route and command metadata. It has no database search endpoint.

## Preferences and integration

`PreferencesProvider` is the typed read and update boundary for theme, sidebar, density, page size, reduced motion, per-table column visibility and sizes, and the dashboard layout. Its versioned browser-local record is parsed with Zod, with defaults for invalid settings and new widgets appended to existing layouts. If local storage is blocked, preferences still work for the session.

The signed-in account ID namespaces the browser cache. Server appearance takes precedence after sign-in unless the user already changed settings during hydration. Edits update local state immediately and synchronize to the account preference endpoint. Authentication changes unmount the old account preference provider. Replace dashboard fixtures once real feature API contracts are available.
