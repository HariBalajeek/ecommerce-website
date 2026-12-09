# Final QA report

## Scope and results

Final regression used Node 24.13.0, npm 11.6.2, Chromium and disposable loopback MongoDB replica sets. The fixture browser suite ran with database access disabled. The live browser scenario bootstrapped its own admin and seeded an isolated database and temporary media directory.

- `npm run lint`, `npm run typecheck`, `npm run build`, and `npm run format:check` exited 0.
- `npm run test:api` exited 0 with 11 passed, 0 failed and 0 skipped. This includes 9 integration tests and 2 pricing unit tests.
- `npm run test:ui` exited 0 with 13 passed, 0 failed and 0 skipped.
- `npm run test:e2e` exited 0 with 1 passed, 0 failed and 0 skipped. Failure screenshots are written under `test-results/` when a browser page is available.
- `node --import tsx /tmp/ecommerce-final-local.mjs` exited 0. The temporary smoke script started and restarted the development launcher on a separate port and read a sentinel record after restart.
- `npm audit` exited 0 and reported zero known dependency vulnerabilities at the time of the check.
- The initial sandboxed API attempt failed before test setup because loopback listeners were denied. The final suites ran with loopback access. Atlas connectivity and deployment remain unverified.

## Coverage matrix

### Passed

- **Platform and admin shell.** Production builds, local readiness, repeat bootstrap, command palette, preferences, table interactions, guarded forms, dashboard layout, and navigation at 320, 390, 820 and 1440 CSS pixels. Configured admin routes open directly in the fixture suite. Activity and Campaigns are placeholders.
- **Staff authentication and RBAC.** Password hashing, disabled-account handling, throttling, expiry, refresh rotation and reuse detection, logout, invitations, resets, password changes, role union, live policy changes, and protected administrator rules. The live browser signs in as the bootstrapped admin.
- **Catalogue, inventory and buying.** API coverage includes a configured variable product, concurrent checkout for limited stock, guest proof requirements and reservation reconciliation. The live mobile browser opens a seeded product, selects its variant, applies a coupon and places a mock-payment order.
- **Pricing and fulfilment.** Checks cover inclusive/exclusive tax, country and weight-based delivery, free shipping thresholds, digital shipping, fixed expected checkout totals, mock failure and retry, tracking, delivery and received-return stock effects.
- **Builder, demo and dashboard.** The browser verifies that the old homepage remains public after draft save and the new content appears after publish. The original demo seed creates 100 products, 50 customers and 150 orders. A second seed preserves those counts plus movement and media record counts. The live dashboard displays the created order. The integration suite verifies that restoring an older revision leaves the current page public until republish. It also reconciles dashboard revenue against the checkout total.

- **Automation.** A matching order amount created one task and one completed run. A higher threshold did not match, and the checkout replay created no extra task.

### Fixed and retested

- Analytics applies permission-based redaction on both report and dashboard endpoints. An analytics-only staff account receives aggregate results with no recent order or activity rows. Authorized recent-order output excludes shipping-address fields.
- Concurrent retries of the same homepage draft publish share one revision.
- A payment retry request that changes the mock result while reusing the same key receives a conflict.
- Concurrent duplicate supplier receipts were tested defensively. One receipt succeeded, one conflicted and stock increased once.

### Not tested

- Exhaustive live coverage of registered customer checkout, allocation across multiple warehouses, manual orders, partial refunds, every promotion type, other automation conditions and actions, every report breakdown, all builder sections and theme combinations, CMS publishing, and media decoder behavior.
- Screen-reader and WCAG audit, cross-browser and real-device coverage, sustained load, database query plans on representative production data and deployment recovery.
- Fresh installation from an empty dependency cache. Existing installed dependencies were used for this QA run.

### Deferred or externally blocked

- Live providers, fulfilment integrations, distributed throttling and protected digital downloads are deferred.
- Atlas connectivity, cloud restore, credential rotation confirmation and deployment checks require independently configured credentials and infrastructure. See [security findings](SECURITY_AUDIT.md).

## Performance

The recent-order report now projects only the fields used by its response. Replay-safe publication avoids redundant writes. The production build reports 121.44 kB gzip for the main admin entry chunk and 116.17 kB gzip for the storefront entry chunk. Additional chunks and CSS load separately. No latency, throughput or performance improvement was measured.
