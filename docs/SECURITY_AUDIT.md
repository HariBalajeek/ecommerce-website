# Security audit

This defensive review covers application behavior and local automated evidence. Hosted infrastructure, secret revocation and production configuration require separate verification.

## Open finding

- **Potentially critical if active.** The example environment contained a credential-bearing Atlas URI and token secret values. The template now uses empty placeholders. The Atlas owner must revoke or rotate the database credential, audit Atlas access, and rotate any deployed token secrets that reused the exposed values. Revocation, credential validity and exposure beyond the workspace were unverified. Use freshly generated secrets in isolated local demos.

## Remediated findings

- **High.** Analytics-only users could receive order details through report responses. Both report routes now share scope checks and limit the recent-order response fields. A dedicated limited staff regression verifies aggregate access and denial of order details.
- **Medium.** Reusing a mock payment retry key with an altered result could return an apparent success. The API now rejects conflicting outcomes. The payment ledger remains simulated.
- **Medium.** Repeating an accepted publish caused a redundant site version. The API records the draft version associated with publication and returns the original revision for a replay.

## Verified controls and remaining review

- Local integration tests cover verified-TLS requirements for production, secure refresh cookies, allowed origins, password hashing, throttling, token expiration and rotation, revoked sessions, one-use recovery and scoped staff APIs.
- Guest order reads require proof in the tested flow. Checkout concurrency, reservation and shipment effects ran against transactions in a disposable replica set.
- No public deployment, external scanning or live credentials were used. Upload validation uses image signatures and local storage. Decoder behavior, distributed rate limits, operational secret storage, backups, log retention and infrastructure policies require production review.
