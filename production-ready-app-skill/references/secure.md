# Secure (AppSec, Auth, and Infrastructure Hardening)

Use this reference when auditing or implementing authentication, authorization, input handling, uploads, encryption, network security, or CI/CD security scanning.

## Authentication and Session Security

- **Hash passwords with Argon2id** (tuned memory/time/parallelism parameters) instead of fast hashes or legacy defaults.
- **Add two-factor authentication (2FA/MFA)** using TOTP or WebAuthn.
- **Add passkeys** (WebAuthn/FIDO2) for phishing-resistant passwordless login.
- **Add PKCE to OAuth/OIDC login** flows to prevent authorization code interception.
- **Configure secure cookies** with `HttpOnly`, `Secure`, and appropriate `SameSite` (`Lax` or `Strict`).
- **Rotate refresh tokens** on every use and revoke the token family if reuse is detected.
- **Make password-reset links single-use**, cryptographically random, and short-lived.
- **Give every login error one generic message** (avoid revealing whether an email/account exists).
- **Show all logged-in devices/sessions** and let users revoke individual sessions remotely.

## Authorization and Data Isolation

- **Implement RBAC** (role-based access control) enforced on the server for every route and action.
- **Check permission on every field** (prevent mass assignment / over-posting, e.g., stopping a user from sending `role: "admin"` in an update payload).
- **Turn on row-level security (RLS)** in the database for multi-tenant isolation as defense in depth.
- **Give services minimum access (least privilege)** with scoped IAM roles and DB users.
- **Put an access gateway / VPN / zero-trust proxy in front of admin panels** instead of exposing them directly to the public internet.
- **Keep a tamper-proof (append-only) audit log** for sensitive reads, role changes, exports, and admin actions.

## Input, Request, and Upload Safety

- **Prevent SQL injection** with parameterized queries / prepared statements everywhere.
- **Validate all inputs on the server** using strict schemas (types, lengths, enums, ranges), even if validated on the client.
- **Add CSRF protection** (anti-CSRF tokens and/or `SameSite` cookies + origin checks) on state-changing requests.
- **Set up CSP (Content Security Policy) headers** to restrict script, frame, and connect sources against XSS.
- **Allow only your own trusted origins in CORS** (never wildcard `*` with credentials).
- **Block SSRF in server-side URL fetches** by allow-listing schemes/hosts and rejecting private/link-local IP ranges and cloud metadata endpoints (`169.254.169.254`).
- **Check upload file type (magic bytes, not just extension) and max size**.
- **Limit unzipped archive size** (protect against zip bombs where a tiny archive expands to petabytes).
- **Scan uploads for malware** asynchronously before making them downloadable or serving from a separate origin.
- **Use signed URLs that expire** for private downloads and direct uploads.

## Webhooks, APIs, Secrets, and Cryptography

- **Keep API keys and secrets on the server** (never ship private keys in client bundles or commit them to Git).
- **Verify webhook signatures** using constant-time comparison (`timingSafeEqual`).
- **Check webhook timestamp and event ID** to block replay attacks and duplicate processing.
- **Add rate limiting** per IP, per user, and stricter limits on auth/expensive endpoints.
- **Add bot detection** (turnstile/captcha/behavioral checks) on signups, logins, and public forms.
- **Force HTTPS everywhere** with TLS 1.2+ and HSTS headers.
- **Encrypt sensitive data fields** at rest (envelope encryption / KMS) in addition to disk encryption.
- **Rotate encryption keys and secrets** regularly with zero-downtime dual-key support.
- **Hide passwords, tokens, and PII in logs** (structured redaction before log emission).
- **Use mTLS between internal services** in sensitive or multi-cluster environments.

## Network, Edge, and Supply Chain

- **Add a WAF (Web Application Firewall)** to block common exploit patterns (SQLi/XSS/scanners).
- **Add DDoS protection** at the edge/CDN layer.
- **Restrict outgoing (egress) traffic** from servers/containers to only required destinations.
- **Scan code for secrets** in pre-commit hooks and CI.
- **Add SAST scans to CI/CD** to catch vulnerable code patterns automatically.
- **Run DAST scans on staging** to probe the running app for misconfigurations and auth flaws.
- **Keep dependencies updated** automatically (Dependabot/Renovate) with lockfiles.
- **Generate an SBOM and scan packages** for known CVEs before release.
- **Sign container images** (e.g., Sigstore/Cosign) and verify signatures at deploy time.
