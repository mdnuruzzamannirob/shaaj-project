# T-083 Pathao public sandbox evidence

Date: 2026-12-21. This is provider-adapter smoke evidence, separate from local HTTP integration fixtures.

- Source contract: [Pathao merchant developer documentation](https://merchant.pathao.com/courier/developer-api). Its public documentation module and published sandbox settings were inspected on this date.
- Environment: `https://courier-api-sandbox.pathao.com`; vendor-published test merchant and existing test Store ID 2.
- Token grant and store discovery: HTTP 200.
- Booking started: `2026-12-21T07:24:30.217Z`.
- Synthetic merchant reference: `ec89be2d-69e2-4e93-bab4-fe69f44e0f2f`.
- Provider consignment: `DS211226GEU4TQ`.
- Booking response and subsequent authenticated tracking: `Pending`, with matching merchant and consignment references.
- Read-only tracking recheck with final client code: `2026-12-21T07:32:12.518Z`.
- Amount to collect: BDT 0; synthetic prepaid parcel, one unit, 0.5 kg. No production endpoint was called.

The HTTP integration suite uses controlled transport and isolated PostgreSQL for concurrent replay, uncertain outcomes, independent booking reconciliation, token renewal, monetary limits and permission revocation. This smoke test verifies the real sandbox token, booking and tracking contract only. It does not establish production merchant configuration, physical pickup/delivery, real COD collection, callbacks, settlement or delivered revenue/COGS posting. Runtime Pathao integration remains disabled unless explicitly configured. Credentials, tokens and recipient details are not retained here.
