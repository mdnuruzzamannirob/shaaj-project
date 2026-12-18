# 12. Security Note

| Field | Value |
| --- | --- |
| Document ID | DOC-12 |
| Phase | Build |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Assets & Threats

| Asset | Threat | Impact | Control |
| --- | --- | --- | --- |
| Credentials | Reuse or guessing | Account takeover | Adaptive hashing and throttling |
| Addresses and orders | Cross-customer lookup | Personal data disclosure | Ownership checks and scoped guest proof |
| Payment flow | Forged or repeated success | Unpaid dispatch | Server verification and deduplication |
| Staff panel | Unauthorized grants | Fraud or stock loss | Separate permissions and audit |
| Supplier balances and financial events | Duplicate payment or altered posting | Incorrect liabilities and profit | Immutable events, independent evidence and scoped approvals |
| Support and privacy artifacts | Cross-customer access | Sensitive data disclosure | Owner checks, recent reauthentication and expiring exports |
| Recovery tokens | Stolen or reused link | Basket disclosure | Digest, expiry, single consumption and owner proof |
| Backup copies | Unauthorized restoration or disclosure | Data loss or exposure | Encrypted restricted storage and isolated restore |
| Media | Unexpected executable content | Browser compromise | Decode and re-encode accepted images |

## 2. Controls Checklist

Proposed baseline for review against [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) Level 1. No implementation control has been verified.

| Area | Decision | Done |
| --- | --- | --- |
| Password storage | Propose [Argon2id](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) with per-user salts, at least 19 MiB, two iterations and one lane. Require 15 characters and allow long passphrases. | No |
| Login protection | Throttle by IP and identity, use generic errors and temporary backoff. | No |
| Session / token | Short access JWT, rotating hashed refresh proof, revoke family on reuse and check revocation on protected calls. | No |
| Access control | Deny by default. Require grants and record ownership at the API. | No |
| Input validation | Reject unknown fields with Zod and enforce size and range limits. | No |
| Injection (SQL / XSS) | Bind queries, sanitize rich text, escape output and constrain URL schemes. | No |
| CSRF / CORS | Allow exact credentialed origins, verify Origin and session-bound CSRF proof on browser writes. | No |
| HTTPS & cookies | Use Secure, HttpOnly and SameSite=Lax for authentication cookies. Scope by environment and avoid broad domain cookies. | No |
| Security headers | Use Helmet, a tested Content Security Policy, frame restrictions and HSTS after HTTPS rollout. | No |
| Secrets | Inject at runtime and rotate on exposure. Exclude private environment files. | No |
| Dependencies | Review lockfile edits, Dependabot alerts and pnpm audit findings before release. | No |
| File upload | Proposed 5 MiB limit. Check decoded JPEG, PNG or WebP, bound dimensions and strip metadata. | No |
| Error handling & logs | Hide stack traces and redact cookies, contact fields, credentials and callback payloads. | No |
| Backup | Restrict restore access, encrypt snapshots and test recovery in isolation. | No |

## 3. Payment Security

| Check | Decision | Done |
| --- | --- | --- |
| Card data | Use hosted checkout. Never persist card numbers or security codes. | No |
| Amount | Reprice the basket from trusted rows. | No |
| Gateway session | Create on the API using an owned live order. | No |
| Callback / IPN | Verify authenticity and independently confirm provider state. | No |
| Match | Check merchant, transaction, order, amount and BDT. | No |
| Duplicate callback | Persist event and transaction references under unique constraints. | No |
| Redirect | Treat navigation only as a prompt to fetch verified status. | No |

## 4. OWASP Top 10 Mapping

[OWASP Top 10 · 2025](https://owasp.org/Top10/2025/) review map.

| OWASP category | Relevant to us? | Where handled |
| --- | --- | --- |
| A01 Broken Access Control | Yes | Order ownership and server-side permission checks |
| A02 Security Misconfiguration | Yes | Origin checks and production settings |
| A03 Software Supply Chain Failures | Yes | Dependency review and protected CI |
| A04 Cryptographic Failures | Yes | Password hashing, TLS and key rotation |
| A05 Injection | Yes | Queries and rich text processing |
| A06 Insecure Design | Yes | Quote, stock and refund invariants |
| A07 Authentication Failures | Yes | Session rotation and reset proofs |
| A08 Software or Data Integrity Failures | Yes | Signed notifications and validated releases |
| A09 Security Logging and Alerting Failures | Yes | Audit events and incident alerts |
| A10 Mishandling of Exceptional Conditions | Yes | Rollback, timeouts and reconciliation |

## 5. Privacy

Collect contact details, delivery addresses, order history, support conversations, consent evidence and limited operational risk signals. Give couriers only necessary fulfillment data. Use optional purpose-specific consent for recovery messages and record every decision with its policy version. Withdrawal blocks future sends, including queued reminders. Verify recent authentication and identity before access or deletion processing. Export only owned records through a short-lived protected artifact. Anonymize eligible contact and support data, revoke sessions and expire recovery tokens without erasing required financial records. Preserve consent evidence only for the approved retention period. Approve retention windows and review exceptions before live processing. Publish the policy at /{locale}/privacy-policy.

## 6. Incident Plan

**Secret exposure** — Revoke and rotate affected credentials, invalidate impacted sessions, preserve redacted evidence, review access and verify recovery with the owner.

**Suspicious order** — Pause dispatch, verify payment independently, restrict manual overrides and record the reviewer and outcome.

## 7. Open Risks

| Risk | Severity | Plan |
| --- | --- | --- |
| Unverified provider notifications | High | Block activation pending replay tests |
| Excess staff access | High | Review permissions using separate test accounts |
| Retention undecided | Medium | Approve the schedule before collecting live data |
| Risk false positives | High | Manual review, auditable reasons and no protected traits |
| Backup or export exposure | High | No public dump URLs or interactive production restore |
