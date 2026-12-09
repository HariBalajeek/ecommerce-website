# Administrative security

## Deployment configuration

- Use a unique MongoDB database for each environment. Keep Atlas credentials and both token secrets in environment-specific secret storage. Require TLS for the database and API in deployments.
- Host admin and API on the same HTTPS site, using the same origin or same-site sibling hostnames. Set the exact frontend URL in `ADMIN_ORIGIN`. Restrict `CORS_ORIGINS` to known storefront and admin origins. The HTTP-only refresh cookie is host-only, `SameSite=Strict`, confined to `/api/v1/auth`, and Secure in production. Cookie-authenticated writes also require the exact origin and explicit request header. Other privileged APIs require a bearer JWT.
- Leave proxy trust disabled on a directly exposed API. Configure trusted proxy boundaries and distribute IP rate limiting before operating behind reverse proxies or multiple instances.
- Configure an explicit delivery provider for production invitations, resets, and security notifications. Development capture is unavailable in production. Password reset delivery is asynchronous and best-effort. Invitation delivery failures are surfaced to authorized staff, who can reissue a pending invitation.
- Treat the captured mail directory and the audit data as restricted. Expire and remove stale files according to local policy. Session metadata stores browser user agent and times. Client IP is used for transient throttling and is not stored in session or audit records.

## Enforcement and limits

Sensitive routes validate object IDs and construct database predicates and writes from allowlisted fields. Security-sensitive writes use database transactions. Audit entries include server-generated request IDs and sanitized action summaries. Audit history has read and export access controls and has no edit or delete endpoint. Its protection from direct database mutation depends on database privileges and operational controls.

Per-account login throttles are shared in MongoDB. The IP limiter is process-local. Per-tab request coalescing works across all supported browsers and cross-tab serialization requires Web Locks. A concurrent refresh outside that coordination can trigger reuse protection and require a fresh login. Browser preference edits use last successful write across devices. Authenticated frontend permission presentation updates at sign-in, renewal, focus, and periodically, while server enforcement applies on every request.

MFA, a production email transport, external log retention, and recovery for a lost protected bootstrap administrator remain operational follow-ups. Database integration tests use an isolated replica set. Atlas connectivity must be verified against a configured Atlas instance.
