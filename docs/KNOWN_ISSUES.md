# Known limits and deferred work

- Atlas was unavailable in this workspace. The verified environment used disposable local MongoDB. Configure Atlas and verify initialization, connectivity and backups separately.
- Payments and refunds are demonstration ledger operations. Real provider authorization, settlement, webhooks, carrier APIs, and externally routed email are integration work. The tax setup is illustrative.
- Digital products can be bought as non-stock items. Protected download delivery is deferred. The invoice and packing slip are printable browser documents.
- Category attributes, variant choices and stock are managed on separate admin screens. Some advanced settings use structured JSON editors. CSV import/export supports basic product fields rather than a complete catalogue backup. Media uses a local storage adapter and image signature checks. A production image pipeline, verified decoding and cloud storage need review.
- CMS stores plain text; formatted rich-text editing and workflows for arbitrary visual-builder pages are pending. Homepage drafts and versions are implemented. Products and categories in the builder inspector are limited to the first page of options.
- Reporting is restricted to the configured currency. Date boundaries use UTC. Estimated gross profit uses recorded item costs and subtracts recognized tax and shipping. Category and best-selling reports show gross merchandise before discounts and refunds.
- The IP rate limiter remains process-local. Guest order proof is scoped to browser session storage. Review distributed deployment, transaction concurrency, retention, idempotency after network loss, auth recovery, and content/media security before production use.
- Saved views, generalized feature-toggle configuration, multi-condition automation, external notification delivery, advanced segmentation, partial purchase receiving and richer campaigns are deferred. Different seed industries change initial theme and editorial assets while retaining the mixed-industry dataset.

## Final QA follow-up

- The removed example Atlas credential needs owner-led rotation or revocation. Atlas connectivity and revocation remain unverified. [Security audit](SECURITY_AUDIT.md)
- Test coverage for browser checkout is limited to one live guest journey on Chromium. Registered checkout, broader builder, marketing and CMS behavior, load testing and assistive technology remain follow-up work. [Coverage matrix](QA_REPORT.md)
