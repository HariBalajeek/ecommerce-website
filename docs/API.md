# Administration API

All paths below are relative to `/api/v1`. JSON responses use `{ success: true, data }` or `{ success: false, error: { code, message } }`. The server returns `X-Request-Id`. Staff and audit lists return `items`, `page`, `pageSize`, and `total`. Authorization follows [RBAC](RBAC.md).

| Method and path                                          | Behavior                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------- |
| GET `/health`, `/ready`                                  | HTTP liveness and MongoDB readiness.                                      |
| POST `/auth/login`, `/auth/refresh`, `/auth/logout`      | Create, rotate, or revoke the session.                                    |
| GET `/auth/me`                                           | Fetch current profile, session ID, and effective permissions.             |
| POST `/auth/password`                                    | Verify the current password, replace it, and revoke active sessions.      |
| POST `/auth/forgot-password`, `/auth/reset-password`     | Request and complete password recovery.                                   |
| POST `/auth/accept-invitation`                           | Set the invited account's password and activate it.                       |
| GET, POST `/staff`                                       | Paginated staff search or staff creation.                                 |
| POST `/staff/invitations`, `/staff/:id/invitation`       | Create or reissue a staff invitation.                                     |
| GET, PATCH `/staff/:id`                                  | Read or edit an allowlisted staff profile.                                |
| PUT `/staff/:id/roles`, `/staff/:id/status`              | Replace role assignments or change account status.                        |
| GET `/staff/:id/activity`                                | Read recent audit entries about or by the staff member.                   |
| POST `/staff/:id/sessions/revoke`                        | Revoke a manageable staff member's sessions.                              |
| GET, POST `/roles`                                       | List roles and assigned counts, or create a custom role.                  |
| GET, PATCH, DELETE `/roles/:id`                          | Read, update, or delete when safeguards allow.                            |
| POST `/roles/:id/duplicate`                              | Copy a delegable role under a new name.                                   |
| GET `/permissions`                                       | Read the registered permission matrix.                                    |
| PATCH `/account/profile`                                 | Edit the authenticated user's personal fields.                            |
| GET, PUT `/account/preferences`                          | Read or update the authenticated user's preference record.                |
| GET `/account/sessions`, POST `/account/sessions/revoke` | View and revoke own active sessions, with scope `one`, `other`, or `all`. |
| GET `/audit`, `/audit/export`                            | Search audit history or export up to 5,000 matching CSV rows.             |

Staff list query parameters include `search`, `role`, `status`, `sort`, `direction`, `page`, and `pageSize`. Audit filters include `search`, exact `action`, `resource`, `page`, and `pageSize`.

Use `Authorization: Bearer <access-token>` for protected requests. Authentication POST routes expect `X-Admin-Request: 1` from the configured admin origin. Login and refresh may return an HTTP-only cookie to the browser. Tokens and passwords must be excluded from logs.

## Commerce endpoints

Protected commerce paths are relative to `/api/v1/commerce`. Each write validates input and requires an action-level grant.

- `GET/POST /products`, `GET/PUT /products/:id`, `POST /products/:id/duplicate`, `POST /products/import`, `GET /products/export`, and `POST /products/bulk`.
- `GET/POST /taxonomy/:kind`, `PUT /taxonomy/:kind/:id`, `GET/POST /media`.
- `GET /stock`, `GET /movements`, `POST /stock/adjust`, `POST /stock/transfer`, `GET/POST /purchase-orders`, `POST /purchase-orders/:id/receive`.
- `GET/POST /orders`, `GET /orders/:id`, `PUT /orders/:id/notes`, `POST /orders/:id/transition`, `POST /orders/:id/cancel`, `POST /orders/:id/refunds`, `GET /returns`, `POST /returns/:id/resolve`.
- `GET /customers`, `GET/PUT /customers/:id`, and `GET /customers/export`.
- `GET/PUT /settings`, `GET/PUT /branding`, `GET /builder`, `PUT /builder/draft`, `POST /builder/publish`, `POST /builder/restore`, `GET/POST /promotions`, `PUT /promotions/:id`.
- `GET /dashboard`, `GET /analytics`, `GET /analytics/export`, `GET/POST /automation`, `PUT /automation/:id`, `GET /tasks`, `PUT /tasks/:id`.

Shop endpoints under `/api/v1/shop` serve `/config`, `/products`, `/products/:slug`, `/content/:kind`, `/content/:kind/:slug` and `/media/:key`. Shopper writes include `POST /quote`, `POST /checkout`, `POST /newsletter`, and `POST /products/:id/reviews`. Customer routes under `/account` handle register, login, logout and profile. `/orders` provides customer history. `/orders/:number` supports lookup, `/retry`, and `/returns`. Guest lookups require the checkout proof header. Shop mutations require the configured storefront origin and `X-Shop-Request: 1`.
