# Security Summary

**Reviewed Files**: 9
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| File Upload Validation | `src/utils/imageProcessor.ts` | 15 | Client upload validation only checked `file.type.startsWith('image/')`, allowing SVG uploads without verifying binary file headers. | High | Fixed | Enforced an explicit PNG/JPEG/WebP/GIF allowlist, 12 MB limit, and binary magic-byte inspection before canvas re-encoding. |
| Missing Anti-CSRF & Strict CORS | `server.ts` | 773 | API endpoints lacked explicit origin allowlist validation and custom anti-CSRF header checks for authenticated mutations. | High | Fixed | Added trusted-origin validation, `X-Requested-With` CSRF enforcement on mutating admin routes, and explicit `Access-Control-Allow-Credentials` rules without wildcards. |
| Missing API Rate Limiting | `server.ts` | 763 | Login and setup endpoints had no per-IP/per-account brute-force throttling. | High | Fixed | Added sliding-window rate limits (15 attempts per 5 minutes for auth routes, 120 requests/min general API) returning `429 Retry-After` plus client cooldowns. |
| NoSQL Operator & Prototype Keys | `server.ts` | 476 | JSON payloads were parsed without recursively rejecting `$`-prefixed operators or prototype pollution keys. | Medium | Fixed | Added `hasUnsafeNoSqlKeys` middleware rejecting `$`-prefixed, `__proto__`, `constructor`, and `prototype` keys across admin and webhook payloads. |
| Token Binding & Cookie Storage | `server.ts` | 144 | Vault session tokens bound only `uid` without `email`, `jti`, or `HttpOnly` cookie attributes. | Medium | Fixed | Bound HMAC-SHA256 vault tokens to both `uid` and verified `email` with `alg`/`jti`/`iat`/`exp` and issued `HttpOnly; Secure; SameSite=None; Partitioned` cookies plus a `/api/admin-lock/logout` endpoint. |
| Password Hash Work Factor | `server.ts` | 64 | New admin/team password hashes used 100,000 PBKDF2 iterations. | Medium | Fixed | Upgraded new hashes on both server and client fallback to 600,000 PBKDF2-SHA256 iterations (`pbkdf2v2`) while retaining constant-time legacy hash compatibility. |
| Production Source Maps | `vite.config.ts` | 68 | Vite build config did not explicitly disable source maps or block `.map` indexing. | Low | Fixed | Set `sourcemap: false` in `vite.config.ts` and added `/*.map` noindex/no-store rules in `public/_headers`. |
| Production Console PII | `src/lib/firebase.ts` | 61 | Error telemetry logged full `authInfo` (including user email) to the browser console in production builds. | Low | Fixed | Restricted detailed `authInfo` logging to development mode; production logs emit only sanitized operation and path metadata. |
| Missing Webhook Signature Guard | `server.ts` | 1126 | No signed webhook verifier existed for future order-sync callbacks. | Medium | Fixed | Added `/api/webhooks/order-sync` with raw-body HMAC-SHA256 verification (`timingSafeEqual`) and 5-minute timestamp replay protection. |
| Path & Outbound Fetch Guards | `server.ts` | 56 | Local image serving and outbound Google verification calls lacked explicit trailing `path.sep` confinement and host allowlist checks. | Medium | Fixed | Added `assertSafeGoogleApiUrl` with `redirect: 'error'`, trailing `path.sep` confinement checks, and sandbox CSP headers on SVG responses. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Row-Level Access Control | `firestore.rules` | Default-deny root rule, strict `isValidId` path checks, verified-email admin/team checks, and field-level validation helpers checked by `@firebase/eslint-plugin-security-rules`. |
| No LocalStorage Auth Tokens | `src/components/AdminPanel.tsx` | Vault tokens stay exclusively in React memory and `HttpOnly` server cookies, with an automatic 30-minute idle lock. |
| Multi-Factor Admin Verification | `src/components/AdminPanel.tsx` | Admin access requires both an authorized hashed password and verified Google OAuth `emailVerified` confirmation. |
| Secrets & Key Isolation | `.env.example` | Sensitive keys stay in server `process.env` (`ADMIN_PANEL_PASSWORD`, `WEBHOOK_SECRET`, in-memory `ADMIN_SESSION_SECRET` with random fallback); zero secrets hardcoded in client bundles. |
| XSS & Content Security Policy | `public/_headers` | Strict HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) applied across static Cloudflare assets and Express responses. |

## PoC Verification

### SVG / Malicious File Upload Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted File Upload MIME Check |
| Impact | High |
| Affected File | `src/utils/imageProcessor.ts:15` |
| Test Scenario | Uploading a crafted `payload.svg` (`image/svg+xml`) containing embedded script content into a product or logo uploader. |

#### How It Was Fixed
Added `validateImageUpload` enforcing a strict raster MIME allowlist (PNG, JPEG, WebP, GIF), a 12 MB raw byte ceiling, and magic-byte signature validation before `FileReader` or `<canvas>` processing.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `compressProductImage(file)` or `compressLogoImage(file)` invokes `validateImageUpload(file)` | Entry guard reached |
| 2 | `ALLOWED_IMAGE_MIME_TYPES.has('image/svg+xml')` evaluates to `false` | Upload rejected before reading bytes |
| 3 | Even if renamed to `.png`, binary magic-byte inspection rejects non-PNG/JPEG/WebP/GIF headers | **Handled Safely** |

#### Conclusion
**Fix Verified** - Neither SVG payloads nor disguised non-image files can pass upload validation.

### Cross-Origin / CSRF Request Forgery on Admin Routes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Origin & Anti-CSRF Validation |
| Impact | High |
| Affected File | `server.ts:773` |
| Test Scenario | Cross-origin `POST /api/admin-team/upsert` from `https://evil.example` without `X-Requested-With: XMLHttpRequest`. |

#### How It Was Fixed
Added `/api` middleware verifying `Origin` against same-host and explicit allowlisted store origins, paired with required `X-Requested-With: XMLHttpRequest` verification on mutating admin endpoints.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `app.use('/api', ...)` at `server.ts:773` | Origin checked against allowlist |
| 2 | `isOriginAllowed` evaluates to `false` for untrusted `Origin: https://evil.example` | Blocked with HTTP `403` |
| 3 | Same-origin browser requests without `X-Requested-With` are also blocked at mutating admin check | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unauthorized cross-origin and CSRF submissions are rejected before reaching route handlers.

### Credential Brute-Force & Unsigned Webhook Replay

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Brute-Force Rate Limit & Webhook HMAC Verification |
| Impact | High |
| Affected File | `server.ts:873` |
| Test Scenario | Burst of 20 rapid login requests to `/api/admin-lock/login-credentials` or an unsigned payload to `/api/webhooks/order-sync`. |

#### How It Was Fixed
Added sliding-window rate limiting (`checkRateLimit`) returning HTTP `429` with `Retry-After`, plus HMAC-SHA256 signature and 5-minute timestamp validation (`verifyWebhookSignature`) on `/api/webhooks/order-sync`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | 16th login request within 5 minutes hits `checkRateLimit` | Exceeds 15-request threshold |
| 2 | Server sets `Retry-After` and returns HTTP `429` | Login attempt throttled |
| 3 | Unsigned or stale `POST /api/webhooks/order-sync` fails `verifyWebhookSignature` with `crypto.timingSafeEqual` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Brute-force login floods and forged/replayed webhook requests are blocked cleanly.
