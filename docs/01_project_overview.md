# 01. Project Overview

| Field | Value |
| --- | --- |
| Document ID | DOC-01 |
| Phase | Planning |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Summary

SHAAJ sells its own apparel directly to shoppers in Bangladesh. Staff manage purchased inventory from inspection through delivery, supplier settlement and returns. The platform also covers operational finance, support and privacy requests.

The standalone workspace uses Express.js on Node.js, a Next.js storefront and a React/Vite staff application.

## 2. Problem Statement

A shopper choosing a size needs to know whether that exact color and fit can ship. Checking availability through messages or separate stock sheets can leave two customers expecting the last unit. SHAAJ connects the size guide, available stock and checkout.

## 3. Store Profile

| Field | Detail |
| --- | --- |
| Store name | SHAAJ |
| Product category | Single-brand apparel |
| Catalog size (MVP) | Opening SKU count pending |
| Target market | Bangladesh |
| Currency & language | BDT · Bangla and English |
| Delivery area | Active courier service areas in Bangladesh |

## 4. Target Users

| Persona | Age / Background | Device | Main need |
| --- | --- | --- | --- |
| Shopper | First or repeat buyer | Phone or desktop | Choose a fit and track delivery |
| Operator | Stock and fulfillment staff | Tablet or desktop | Receive, pick and reconcile units |
| Administrator | Store manager | Desktop | Control access and review sales |

## 5. Goals & Success Metrics

| Goal | Metric | Target |
| --- | --- | --- |
| Accurate availability | Oversold units in last-item tests | 0 |
| Correct billing | Duplicate charges recorded on replay | 0 |
| Reliable delivery | Critical fulfillment scenarios passing | 100% |

**Project purpose** — Real business. Targets are proposed launch checks.

## 6. Scope

**In scope** — Bilingual storefront, staff access, buying, inventory, merchandising, pricing, checkout, payments, shipping, after-sales service, alerts, reports, inspection, supplier payables, operating expenses, profitability, customer support, risk and privacy.

**Out of scope** — Multi-brand retail, marketplace sellers and payouts, dropshipping, subscriptions, manufacturing and full statutory accounting or ERP.

## 7. Assumptions, Constraints & Risks

| Type | Description | Mitigation |
| --- | --- | --- |
| Assumption | Stock is received before sale | Count receipts by SKU |
| Constraint | Provider access varies | Only offer tested methods |
| Risk | Size mismatch | Show measurements by product |

## 8. Timeline

| Start date | Target MVP date | Hours per week |
| --- | --- | --- |
| Unscheduled | Pending capacity review | Unconfirmed |
