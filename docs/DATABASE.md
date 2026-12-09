# MongoDB database

The application now targets MongoDB Atlas and uses Mongoose for explicit models, references, validation, and indexes. MongoDB was selected for the Phase 3 architecture and supports the required administrative transactions on a replica set. The retired Prisma configuration contained a datasource and an empty migration history. Existing PostgreSQL databases and data were left in place.

## Atlas setup

1. Use a suitable Atlas cluster. Create a database-scoped user with access to the application database, including index creation for the initialization command. Add the API host's current egress IP or approved CIDR to the project's IP access list.
2. From **Connect → Drivers → Node.js**, copy the Atlas URI. Replace the password placeholder with the URL-encoded database password. Keep TLS enabled and preserve Atlas URI options.
3. Put the URI in `MONGODB_URI`, set `MONGODB_DB_NAME`, and configure both token secrets in `.env`. Run `npm run db:seed` to create collections, indexes, permissions, and default roles or run `npm run db:bootstrap` to do that and create the initial administrator.
4. Start the API and call `/api/v1/ready`. HTTP 200 with `database: connected` confirms a successful ping. Liveness remains HTTP 200 when database setup is pending and indicates its state separately.

Use a replica set for local development too. Transactions depend on this topology. Integration tests create a separate generated database on a temporary loopback replica set and dispose of it after execution. [Atlas driver connection instructions](https://www.mongodb.com/docs/atlas/driver-connection/)

## Models and indexes

| Model                               | Relationship and indexes                                                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User                                | Unique normalized email, status index, role and status index, and name sorting index. References multiple roles. Password hash is excluded from normal queries. |
| Role                                | Unique normalized name and sparse unique system key. References stable permission keys.                                                                         |
| Permission                          | Unique permission key with module and action metadata.                                                                                                          |
| Session                             | References a user and indexes user plus revocation state. TTL uses absolute expiration.                                                                         |
| RefreshToken                        | References a session. Unique HMAC digest, single-use timestamp, and TTL.                                                                                        |
| StaffInvitation, PasswordResetToken | Reference a user. Unique digest, user and usage index, and TTL.                                                                                                 |
| UserPreference                      | Unique user reference. Stores appearance and security notification preferences.                                                                                 |
| AuditLog                            | Actor and resource identifiers, newest-first index, resource and date index.                                                                                    |
| SecurityEvent                       | Optional user reference and 30-day expiration TTL.                                                                                                              |
| LoginThrottle                       | Unique keyed email digest and expiry TTL.                                                                                                                       |
| AdministrationLock                  | Unique lock key. Serializes privileged staff and role writes inside transactions.                                                                               |

The API reuses a bounded pool per process. It checks expiration on every credential lookup because MongoDB's TTL cleanup is asynchronous. Index creation and registry seeding are explicit operations and should run before enabling staff access. No request opens its own database connection.

## Commerce collections

Commerce collections cover taxonomy, products, a SKU registry, media, warehouses through taxonomy, warehouse stock and movements, customer accounts and sessions, order snapshots, payments, returns, purchase orders, promotions, store configuration, site drafts and revisions, reviews, newsletter subscriptions, automation rules, executions, and tasks.

Product slug, SKU, checkout key, order number, payment key, promotion code, customer email, media key, and configuration key have unique indexes. Stock uses a unique SKU/warehouse pair and builder versions use a unique slug/revision pair. Query indexes support published products, order timelines, customer history, stock, returns and automation. Customer session TTL cleanup is supplemented with explicit expiration checks.

Keep the default media directory with the database backup or configure `COMMERCE_MEDIA_DIR`. Images use content-addressed filenames. Media records reference local files. Existing installations need to rerun `npm run db:seed` to create indexes and register new permissions.
