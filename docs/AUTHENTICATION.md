# Administrator authentication

1. The browser posts credentials to the auth endpoint with the configured admin origin and the admin request header. The API checks the address and password, account status, IP allowance, and temporary account throttle.
2. An accepted login creates an audited session and a refresh token in a transaction. The API returns a short-lived access JWT and sends a host-only HTTP-only refresh cookie.
3. The admin keeps the JWT in memory. On reload or a 401, one refresh request rotates the cookie and obtains fresh identity and permission data. Web Locks serialize cookie mutations across tabs on supporting browsers.
4. An already-used refresh token for an active session revokes that session and records a security event. Revoked or expired sessions are rejected even if their access JWT has time remaining.
5. Logout revokes the session. Password change and password reset revoke all sessions for that account. Users can list and revoke their own sessions, and authorized staff administrators can revoke sessions for manageable accounts.

Passwords use Argon2id. Refresh, reset, and invitation secrets are generated from 32 random bytes and stored as domain-separated HMAC digests. The access secret signs access JWTs only. The separate refresh secret keys credential and throttle digests. Reset links expire after 30 minutes and invitations after 48 hours. Both are single-use and placed in URL fragments for browser routes.

Bootstrap reads `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. It is repeatable for the initial active administrator and refuses to overwrite credentials or grant an existing account administrator membership.

In development, set `DEVELOPMENT_MAIL_DIR` to a private directory. Each capture is an exclusive file with restrictive permissions. Treat captured reset and invitation URLs as credentials. Password changes can also issue a security notification according to the account preference. Real email requires a provider implementation and explicit configuration. Ordinary API responses never contain reset or invitation tokens.
