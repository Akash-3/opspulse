# Security review

- Passwords require 12 characters and must fit in 72 UTF-8 bytes. bcrypt cost 12. Signing requires a separate random secret of at least 32 bytes. JWTs use HS256, issuer and audience checks, 15-minute expiry and a database session ID.
- Refresh cookies use 32 random bytes. Only the SHA-256 digest is indexed. Atomic rotation rejects an old digest. Session lifetime is seven days from login. Password changes revoke all sessions.
- Cookies use HttpOnly and SameSite Strict. Production enforces Secure. Deploy behind HTTPS with the exact APP_ORIGIN. Requests with mismatched Origin are rejected. Helmet and rate limits apply. Logs use route patterns and status, excluding bodies and cookies.
- Clients cannot choose socket rooms. The server checks the session at handshake and before sending a change signal. Queries constrain owner independently. IDs and input shapes are validated. Search strings are escaped.
- Public monitoring accepts HTTP(S) GET and HEAD on default ports. Credentials, fragments, IP literals and local suffixes are rejected. Every probe resolves again, rejects non-public results including mixed answers and pins an IPv4 address with the original host and TLS name. No redirects, cookies, user-supplied headers or insecure TLS options are used. Never put secrets in query strings. Restrict network egress and monitor only endpoints you are authorized to check.
- The development simulator uses a fixed destination and service ID. Controls require a separate bearer secret. Production disables the demo route. No database or simulator port is published by Compose.
- CSV fields are quoted and quotes doubled. Potential formula text gets an apostrophe prefix. Tests include leading whitespace and Unicode variants.

## Before external deployment

The supplied Compose stack targets local development. Add authenticated MongoDB, encrypted transport, outbound firewall rules, per-destination quotas, registration controls, a trusted proxy configuration and shared rate limiting before exposing it. Review backup encryption, deletion requirements and alert access. Rotate secrets on suspected disclosure. npm audit covers package advisories only. No penetration test or compliance certification is claimed.
