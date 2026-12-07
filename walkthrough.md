# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 1

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Forged Link Protocol / Host Header | `src/lib/url.ts` | 10-20 | `resolveBaseUrl` concatenated raw `X-Forwarded-Proto` and `X-Forwarded-Host` header values when constructing the shareable `url` returned by `POST /api/pastes`, allowing a spoofed header to produce a `javascript://` or malformed URL. | Medium | Fixed | Added strict protocol allowlisting (`http` / `https` only) and RFC-style hostname/port validation with safe fallback to validated `Host` / `APP_URL`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & Database Credentials | `src/db/index.ts`, `src/db/drizzle.config.ts` | Database credentials (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) are read strictly from server-side `process.env` and never exposed to client bundles or API responses. |
| SQL Injection Prevention | `src/lib/paste-service.ts`, `src/lib/id.ts` | All queries use Drizzle ORM parameterized bindings, and paste IDs are validated against a strict URL-safe character pattern before database access. |
| Cross-Site Scripting (XSS) | `src/components/PasteViewer.tsx` | Paste content is rendered strictly inside React text nodes (`<pre><code>{paste.content}</code></pre>`), with zero `dangerouslySetInnerHTML` or HTML evaluation, plus `X-Content-Type-Options: nosniff`. |
| Concurrency & Expiration Integrity | `src/lib/paste-service.ts`, `src/lib/clock.ts` | View counting uses a single atomic conditional PostgreSQL `UPDATE ... WHERE ... RETURNING` statement; `x-test-now-ms` is ignored completely unless `TEST_MODE=1`. |
| Caching & Request Bounds | `src/server-app.ts`, `src/routes/api.ts`, `src/lib/validation.ts` | API responses set `Cache-Control: no-store`, disable Express `ETag` generation (zero `304` responses), and enforce 256 KiB UTF-8 content / 320 KiB JSON payload limits with strict Zod schemas. |
| Authentication & Ownership | `src/middleware/auth.ts`, `src/routes/api.ts` | Authenticated paste history (`GET /api/my-pastes`) and deletion (`DELETE /api/pastes/:id`) verify Firebase Admin ID tokens and enforce `pastes.user_id = dbUser.id` ownership server-side without wildcard CORS. |

## PoC Verification

### Forged Link Protocol / Host Header Injection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Forwarded Header URL Construction |
| Impact | Medium |
| Affected File | `src/lib/url.ts:7-63` |
| Test Scenario | `POST /api/pastes` with headers `X-Forwarded-Proto: javascript` and `X-Forwarded-Host: evil.com/steal?x=` |

#### How It Was Fixed
`resolveBaseUrl` now restricts protocols strictly to `http` or `https` via `sanitizeProtocol` and validates hostnames/ports against `SAFE_HOST_PATTERN` via `sanitizeHost`, rejecting invalid forwarded headers and falling back to the validated request `Host` header or `APP_URL`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with `X-Forwarded-Proto: javascript` and `X-Forwarded-Host: evil.com/steal?x=` reaches `POST /api/pastes` in `src/routes/api.ts` | Enters `resolveBaseUrl(req)` |
| 2 | `sanitizeProtocol` in `src/lib/url.ts` checks `'javascript'` against `['http', 'https']` | Rejected; falls back to `req.protocol` (`http`) |
| 3 | `sanitizeHost` in `src/lib/url.ts` tests `'evil.com/steal?x='` against `SAFE_HOST_PATTERN` | Rejected (contains `/` and `?`); falls back to validated `req.get('host')` |
| 4 | Final `url` returned is `http://127.0.0.1:<port>/paste/<id>` (verified by automated integration test) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted forwarded protocol and host headers can no longer inject `javascript:` schemes or arbitrary paths into generated paste URLs.
