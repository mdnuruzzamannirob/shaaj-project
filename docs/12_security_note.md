# 12. Security Note

| Field | Value |
| --- | --- |
| Document ID | DOC-12 |
| Phase | Build |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-22 |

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

### Release staff permissions

Provision named staff accounts with the smallest grant set needed for their duties. Use the existing role management API and seed definitions as the grant catalog. Omit any capability outside the assigned duties. Validate the effective grants using separate staging accounts before provisioning production users. Review combinations of roles as well as individual roles.

| Staff duty | Release grant allocation |
| --- | --- |
| Access administration | `permissions.read`, `roles.read`, `roles.create`, `roles.update`, `roles.assign`, `users.read`, `users.update`. Reserve for designated access administrators. |
| Expense posting | Grant `expenses.post` to designated posting staff with `EXPENSE_POSTER_ROLE` and `pnpm --filter @shaaj/api seed:expense-posting`. The seed also grants `expenses.read`. |
| Support agents | Grant `support.read` and `support.reply` to designated agents via `SUPPORT_AGENT_ROLE` and `pnpm --filter @shaaj/api seed:support`. Agents can access unassigned tickets and their own assignments. |
| Support supervisors | Grant `support.assign` and `support.status` via `SUPPORT_SUPERVISOR_ROLE` and `pnpm --filter @shaaj/api seed:support-supervisor`. The status grant is required in addition to the assignment grant when changing state. |
| Catalog and merchandising | Catalog, category, attribute, variant, media, pricing, coupon, collection, banner and lookbook grants for assigned resources. Split read and write access by duty. |
| Receiving and stock | Purchase receiving, inventory and movement reads for stock operators. Assign inventory adjustment, transfer, disposal and quality inspection only to staff responsible for those operations. Keep supplier settlement under finance. |
| Fulfillment | `orders.read`, `orders.transition`, `shipments.read`, `shipments.create`, `shipments.transition` for dispatch staff. Assign `shipping.sync` only to staff responsible for carrier bookings and status checks. |
| After-sales and risk | Assign return, exchange and review grants by queue. Limit `fraud-prevention.review` and `fraud-prevention.decide` to risk reviewers who handle the corresponding duties. |
| Finance and reporting | Assign `payments.read`, `payments.reconcile`, refund grants, finance and supplier payable access by duty. Restrict `refunds.transition` to designated refund operators. Use `analytics.read` for aggregate reporting. Assign `expenses.read`, `expenses.category`, `expenses.create` and `expenses.update` to the expense duties that require them. |
| Audit and backups | Assign `audit.read` to auditors and `backup.read` to staff who review run metadata. Backup restore uses a separate restricted operator identity. |
| Privacy and policy | Limit settings writes to designated policy editors. Assign `privacy.review` and `privacy.resolve` only to designated reviewers using `seed:privacy-reviewer` and the explicit `PRIVACY_REVIEWER_ROLE`. Exclude export proof query strings from proxy access logs. |

Verify that customers and anonymous visitors cannot read staff audit or backup data, staff without the relevant grant receive 403, revoked grants invalidate affected sessions, and metadata responses omit backup artifact keys. Existing local evidence is in [the mounted HTTP integration suite](../apps/api/test/integration/session-http.integration-spec.ts). Production account assignments and verification belong in the release rehearsal. [OWASP access-control guidance](https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/)

### Release retention schedule

These are project operating windows. Expiry controls access immediately. Cleanup eligibility specifies when T-123 may remove a record or clear its expired proof. Run the first cleanup in report-only mode on staging and record counts by category.

| Data | Window and disposition |
| --- | --- |
| Email verification and password recovery proofs | Honor each recorded expiry or prior use. Eligible for deletion seven days after invalidation. |
| Refresh session proofs | Honor the recorded expiry or revocation. Eligible for cleanup seven days after invalidation. Preserve security audit events separately. |
| Guest carts and recovery proofs | Guest access follows the existing 30-day rolling cart expiry. Clear expired recovery links seven days after expiry. After seven days past cart expiry, delete guest carts and lines only when unreferenced. For referenced carts, preserve the record and relationship and clear the guest proof after the same grace period. |
| Anonymous visits | Retain raw visits for 90 days from first observation, then delete the visit row and its attribution link. Report conversion for the retained window. Preserve orders independently. |
| Consent, audit and privacy requests | Preserve active consent and withdrawal evidence needed for enforcement. Review closed requests, superseded consent and audit evidence after 12 months. Resolve exceptions and holds before manual disposal. |
| Delivery contacts and support | Keep contact details needed for active orders, returns, disputes or support. Review eligibility for anonymization 90 days after all related obligations close, or through an approved verified privacy request. Preserve necessary evidence under an active hold. |
| Financial, tax and settlement evidence | Preserve order amounts, payments, refunds, settlements, stock history and financial postings. Exempt these records from automated deletion and use the authorized finance records process for disposition. |

Exclude active disputes, investigations and preservation holds from cleanup. For a deletion request, the designated reviewer checks the organization's hold and dispute records before attesting to the retention review in API-248. The API blocks supported in-flight obligations and preserves issued invoice snapshots and financial evidence. Provision production reviewer grants after the operational hold-review process is in place. Recheck eligibility inside the cleanup transaction and log aggregate counts without personal data. Use the isolated recovery rehearsal to measure the proposed 24-hour RPO and four-hour RTO. [NIST data minimization guidance](https://csrc.nist.gov/glossary/term/minimization)

## 6. Incident Plan

**Secret exposure** — Revoke and rotate affected credentials, invalidate impacted sessions, preserve redacted evidence, review access and verify recovery with the owner.

**Suspicious order** — Pause dispatch, verify payment independently, restrict manual overrides and record the reviewer and outcome.

## 7. Open Risks

| Risk | Severity | Plan |
| --- | --- | --- |
| Unverified provider notifications | High | Block activation pending replay tests |
| Excess staff access | High | Review permissions using separate test accounts |
| Retention enforcement pending | Medium | Verify cleanup and release rehearsal against the documented schedule |
| Risk false positives | High | Manual review, auditable reasons and no protected traits |
| Backup or export exposure | High | No public dump URLs or interactive production restore |
