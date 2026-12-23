# Security

## Report a problem

Contact the repository owner privately. Do not open a public issue for a vulnerability.

## What is in place

| Area | Measure |
|---|---|
| Passwords | Salted hashes, a minimum length, and a limit on sign-in attempts |
| Sessions | Random token in an HttpOnly, SameSite cookie. Only a keyed hash is stored. Sessions end on sign-out, expiry and account deletion |
| State changes | A CSRF token on every write by a signed-in user |
| Access | Role and owner checks in the API. Another person's record returns 404 |
| Public data | Classification and publication are checked before listing, search, graph, export and assistant retrieval |
| Private responses | `no-store` and `noindex` on private pages and API routes. Requests are logged by path, without bodies or cookies |
| Rate limits | Per visitor address. `X-Forwarded-For` is believed only from `ATLAS_TRUSTED_PROXIES` |
| Browser | Content Security Policy, no framing, no outside scripts, maps or fonts |
| Input | Typed validation, capped page sizes, graph sizes and trial counts |
| Files | CSV cells that a spreadsheet could run as a formula are neutralized |
| Assistant | Read-only and has no tools. Retrieved text is treated as data |
| Production start | The API will not start with `ATLAS_ENVIRONMENT=production` and the default secret or an insecure cookie |

Tests for these are in `tests/api/test_private_api.py`, `tests/e2e/flows.spec.ts` and `tests/e2e/admin.spec.ts`.

## Before a public deployment

1. Set `ATLAS_ENVIRONMENT=production`, a long random `ATLAS_SESSION_SECRET` and `ATLAS_COOKIE_SECURE=true`.
2. Set `ATLAS_LOCAL_PREVIEW=false` until a person has reviewed the content.
3. Put TLS in front, and set `ATLAS_TRUSTED_PROXIES` to the web server's address only. A wider range lets visitors choose their own rate-limit bucket.
4. Use PostgreSQL with its own credentials and backups.

## Known limits

- Rate-limit counters are in the memory of one API process. Several processes need a shared store.
- There is no multi-factor sign-in, password reset by email or email verification.
- The page policy allows inline scripts, because Next.js uses them to start a page. A nonce would be stronger.
- The API reference page at `/api/docs` loads its viewer from a public CDN. The Atlas itself does not.
- No outside party has tested the security of this application.
