# 07. API Documentation

| Field        | Value       |
| ------------ | ----------- |
| Document ID  | DOC-07      |
| Phase        | Implemented |
| Owner        | Nirob       |
| Status       | Implemented |
| Version      | 1.0         |
| Created      | 2026-12-18  |
| Last updated | 2026-12-23  |

## 1. API Overview

| Item                  | Value                                                           |
| --------------------- | --------------------------------------------------------------- |
| Base URL (local)      | <http://localhost:4000/api/v1>                                  |
| Base URL (production) | HTTPS API origin pending, same /api/v1 prefix                   |
| Versioning            | Major version in path                                           |
| Format                | JSON, UTF-8. Provider callbacks use verified provider formats   |
| Auth                  | HttpOnly cookies and server-side permissions                    |
| Pagination            | Optional page and limit, default 1 and 20, maximum 100 per page |
| Date format           | ISO 8601 UTC. Date filters use inclusive local calendar dates   |
| OpenAPI file          | apps/api/docs/openapi/openapi.json                              |
| Postman collection    | apps/api/docs/postman/SHAAJ.postman_collection.json             |

## 2. Authentication

Passport strategies and middleware handle customer/staff sessions. Apply auth, ownership and permission middleware at protected routes; centralized error middleware follows the routers.

Customer and staff logins issue separate access and refresh cookies. Proposed lifetimes are 15 minutes and 7 days. Rotate refresh proof on renewal. Validate Origin and X-CSRF-Token for browser mutations, including guest writes. Fetch GET /auth/csrf on browser startup and after session rotation. Keep its response token in memory. Browser clients send credentials automatically and omit Authorization. Staff roles below are required permissions. Each action may additionally require an approval or execution permission. Resolve the specific grant from the requested action before processing. Recheck ownership on every object lookup.

Guest cart writes issue an opaque cookie. Recovery links require one-time ownership proof and must not grant order or account access. Order creation issues a separate order-scoped cookie. Registered customers use account ownership. Post-purchase self-service requires an account. Staff handle verified guest requests. Monitor access is internal only.

The endpoint summary and details below are the maintained API contract. The OpenAPI specification and Postman collection are generated from this document and checked in CI. The Express API serves Swagger UI at `/api/v1/docs/` and the raw specification at `/api/v1/openapi.json`. Generated schemas describe the documented examples; this document remains authoritative for full validation rules and behavior. See the [API artifact workflow](../apps/api/docs/README.md).

## 3. Endpoint Summary

| Module            | Method | Path                                               | Auth                   | Role                              | Purpose                                                  | Feature ID |
| ----------------- | ------ | -------------------------------------------------- | ---------------------- | --------------------------------- | -------------------------------------------------------- | ---------- |
| auth              | POST   | `/auth/register`                                   | No                     | Public                            | [Register a customer](#api-001)                          | F-01       |
| auth              | POST   | `/auth/verify`                                     | No                     | Public                            | [Verify email](#api-002)                                 | F-01       |
| auth              | POST   | `/auth/login`                                      | No                     | Public                            | [Start customer session](#api-003)                       | F-01       |
| auth              | POST   | `/auth/staff/login`                                | No                     | Public                            | [Start staff session](#api-004)                          | F-01       |
| auth              | POST   | `/auth/refresh`                                    | Refresh cookie         | Refresh                           | [Rotate session proof](#api-005)                         | F-01       |
| auth              | POST   | `/auth/logout`                                     | Session                | Signed in                         | [Revoke current session](#api-006)                       | F-01       |
| auth              | POST   | `/auth/forgot-password`                            | No                     | Public                            | [Request password recovery](#api-007)                    | F-01       |
| auth              | POST   | `/auth/reset-password`                             | No                     | Public                            | [Replace forgotten password](#api-008)                   | F-01       |
| auth              | POST   | `/auth/password`                                   | Session                | Signed in                         | [Change password](#api-009)                              | F-01       |
| auth              | GET    | `/auth/sessions`                                   | Session                | Signed in                         | [List personal sessions](#api-010)                       | F-01       |
| auth              | DELETE | `/auth/sessions/{id}`                              | Session                | Signed in                         | [Revoke selected session](#api-011)                      | F-01       |
| customers         | GET    | `/me`                                              | Session                | Customer                          | [Read own profile](#api-012)                             | F-02       |
| customers         | PATCH  | `/me`                                              | Session                | Customer                          | [Update profile](#api-013)                               | F-02       |
| addresses         | GET    | `/me/addresses`                                    | Session                | Customer                          | [List saved addresses](#api-014)                         | F-02       |
| addresses         | POST   | `/me/addresses`                                    | Session                | Customer                          | [Save an address](#api-015)                              | F-02       |
| addresses         | PATCH  | `/me/addresses/{id}`                               | Session                | Customer                          | [Change saved destination](#api-016)                     | F-02       |
| addresses         | DELETE | `/me/addresses/{id}`                               | Session                | Customer                          | [Remove saved address](#api-017)                         | F-02       |
| products          | GET    | `/products/{slug}`                                 | No                     | Public                            | [Show garment details](#api-018)                         | F-03       |
| search            | GET    | `/search`                                          | No                     | Public                            | [Find visible garments](#api-019)                        | F-04       |
| search            | GET    | `/search/suggestions`                              | No                     | Public                            | [Suggest matching names](#api-020)                       | F-04       |
| inventory         | POST   | `/admin/inventory/adjustments`                     | Staff session          | inventory.adjust                  | [Record stock correction](#api-021)                      | F-06       |
| inventory         | POST   | `/admin/inventory/transfers`                       | Staff session          | inventory.transfer                | [Move stock between sites](#api-022)                     | F-06       |
| purchases         | POST   | `/admin/purchases/{id}/receipts`                   | Staff session          | purchases.receive                 | [Receive outstanding goods](#api-023)                    | F-05       |
| cart              | GET    | `/cart`                                            | Session or guest proof | Shopper                           | [Read current basket](#api-024)                          | F-07       |
| cart              | PUT    | `/cart/items/{id}`                                 | Session or guest proof | Shopper                           | [Set variant quantity](#api-025)                         | F-07       |
| cart              | DELETE | `/cart/items/{id}`                                 | Session or guest proof | Shopper                           | [Remove a variant](#api-026)                             | F-07       |
| cart              | POST   | `/cart/merge`                                      | Session                | Customer                          | [Merge guest basket](#api-027)                           | F-07       |
| wishlist          | GET    | `/me/wishlist`                                     | Session                | Customer                          | [Read saved garments](#api-028)                          | F-07       |
| wishlist          | PUT    | `/me/wishlist/{id}`                                | Session                | Customer                          | [Save a garment](#api-029)                               | F-07       |
| wishlist          | DELETE | `/me/wishlist/{id}`                                | Session                | Customer                          | [Remove favorite](#api-030)                              | F-07       |
| checkout          | POST   | `/checkout/quotes`                                 | Session or guest proof | Shopper                           | [Price current basket](#api-031)                         | F-08       |
| orders            | POST   | `/orders`                                          | Session or guest proof | Shopper                           | [Place order and hold units](#api-032)                   | F-09       |
| orders            | GET    | `/me/orders`                                       | Session                | Customer                          | [List order history](#api-033)                           | F-09       |
| orders            | GET    | `/orders/{id}`                                     | Session or guest proof | Shopper                           | [Read receipt and timeline](#api-034)                    | F-09       |
| orders            | POST   | `/orders/{id}/cancel`                              | Session or guest proof | Shopper                           | [Cancel before dispatch](#api-035)                       | F-09       |
| orders            | GET    | `/orders/{id}/invoice`                             | Session or guest proof | Shopper                           | [Read invoice](#api-036)                                 | F-09       |
| payments          | POST   | `/payments/init`                                   | Session or guest proof | Shopper                           | [Create gateway session](#api-037)                       | F-10       |
| payments          | GET    | `/payments/{id}`                                   | Session or guest proof | Shopper                           | [Read verified payment status](#api-038)                 | F-10       |
| payments          | POST   | `/payments/{provider}/callback`                    | Verified provider      | Provider                          | [Verify incoming payment](#api-039)                      | F-10       |
| payments          | POST   | `/admin/payments/{id}/settlements`                 | Staff session          | payments.reconcile                | [Match COD or gateway funds](#api-040)                   | F-10       |
| shipping          | POST   | `/shipping/{carrier}/callback`                     | Verified provider      | Provider                          | [Record tracking update](#api-041)                       | F-11       |
| returns           | POST   | `/returns`                                         | Session                | Customer                          | [Request return](#api-042)                               | F-12       |
| returns           | GET    | `/returns/eligibility/{lineId}`                    | Session                | Customer                          | [Read claimable return units](#api-042)                  | F-12       |
| exchanges         | POST   | `/exchanges`                                       | Session                | Customer                          | [Request replacement](#api-043)                          | F-12       |
| refunds           | POST   | `/refunds`                                         | Session                | Customer                          | [Request repayment](#api-044)                            | F-12       |
| reviews           | POST   | `/reviews`                                         | Session                | Customer                          | [Submit buyer rating](#api-045)                          | F-15       |
| reviews           | PATCH  | `/reviews/{id}`                                    | Session                | Customer                          | [Revise rating](#api-046)                                | F-15       |
| notifications     | GET    | `/me/preferences`                                  | Session                | Customer                          | [Read channel preferences](#api-047)                     | F-16       |
| notifications     | PATCH  | `/me/preferences`                                  | Session                | Customer                          | [Choose channels](#api-047)                              | F-16       |
| notifications     | PUT    | `/me/notifications/{id}/read`                      | Session                | Signed in                         | [Mark notice read](#api-048)                             | F-16       |
| analytics         | POST   | `/visits`                                          | No                     | Public                            | [Count a storefront visit](#api-049)                     | F-17       |
| analytics         | GET    | `/admin/reports/sales`                             | Staff session          | analytics.read                    | [Read sales results](#api-270)                           | F-17       |
| analytics         | GET    | `/admin/reports/conversion`                        | Staff session          | analytics.read                    | [Read visit conversion](#api-271)                        | F-17       |
| analytics         | GET    | `/admin/reports/products`                          | Staff session          | analytics.read                    | [Read top-selling products](#api-272)                    | F-17       |
| analytics         | GET    | `/admin/reports/customers`                         | Staff session          | analytics.read                    | [Read customer activity](#api-273)                       | F-17       |
| health            | GET    | `/health`                                          | No                     | Public                            | [Check process](#api-051)                                | F-18       |
| health            | GET    | `/health/ready`                                    | Service identity       | Monitor                           | [Check required dependencies](#api-052)                  | F-18       |
| users             | GET    | `/admin/users`                                     | Staff session          | users.read                        | [List users](#api-053)                                   | F-01       |
| users             | GET    | `/admin/users/{id}`                                | Staff session          | users.read                        | [Inspect users](#api-054)                                | F-01       |
| users             | POST   | `/admin/users`                                     | Staff session          | users.create                      | [Create users](#api-055)                                 | F-01       |
| users             | PATCH  | `/admin/users/{id}`                                | Staff session          | users.update                      | [Edit users](#api-056)                                   | F-01       |
| roles             | GET    | `/admin/roles`                                     | Staff session          | roles.read                        | [List roles](#api-057)                                   | F-01       |
| roles             | GET    | `/admin/roles/{id}`                                | Staff session          | roles.read                        | [Inspect roles](#api-058)                                | F-01       |
| roles             | POST   | `/admin/roles`                                     | Staff session          | roles.create                      | [Create roles](#api-059)                                 | F-01       |
| roles             | PATCH  | `/admin/roles/{id}`                                | Staff session          | roles.update                      | [Edit roles](#api-060)                                   | F-01       |
| permissions       | GET    | `/admin/permissions`                               | Staff session          | permissions.read                  | [List permissions](#api-061)                             | F-01       |
| permissions       | GET    | `/admin/permissions/{id}`                          | Staff session          | permissions.read                  | [Inspect permissions](#api-062)                          | F-01       |
| permissions       | PATCH  | `/admin/permissions/{id}`                          | Staff session          | permissions.update                | [Edit permissions](#api-063)                             | F-01       |
| customers         | GET    | `/admin/customers`                                 | Staff session          | customers.read                    | [List customers](#api-064)                               | F-02       |
| customers         | GET    | `/admin/customers/{id}`                            | Staff session          | customers.read                    | [Inspect customers](#api-065)                            | F-02       |
| customers         | PATCH  | `/admin/customers/{id}`                            | Staff session          | customers.update                  | [Edit customers](#api-066)                               | F-02       |
| locations         | GET    | `/locations`                                       | No                     | Public                            | [Browse locations](#api-067)                             | F-02       |
| locations         | GET    | `/admin/locations`                                 | Staff session          | locations.read                    | [List locations](#api-068)                               | F-02       |
| locations         | GET    | `/admin/locations/{id}`                            | Staff session          | locations.read                    | [Inspect locations](#api-069)                            | F-02       |
| locations         | POST   | `/admin/locations`                                 | Staff session          | locations.create                  | [Create locations](#api-070)                             | F-02       |
| locations         | PATCH  | `/admin/locations/{id}`                            | Staff session          | locations.update                  | [Edit locations](#api-071)                               | F-02       |
| products          | GET    | `/products`                                        | No                     | Public                            | [Browse products](#api-072)                              | F-03       |
| products          | GET    | `/admin/products`                                  | Staff session          | products.read                     | [List products](#api-073)                                | F-03       |
| products          | GET    | `/admin/products/{id}`                             | Staff session          | products.read                     | [Inspect products](#api-074)                             | F-03       |
| products          | POST   | `/admin/products`                                  | Staff session          | products.create                   | [Create products](#api-075)                              | F-03       |
| products          | PATCH  | `/admin/products/{id}`                             | Staff session          | products.update                   | [Edit products](#api-076)                                | F-03       |
| variants          | GET    | `/admin/variants`                                  | Staff session          | variants.read                     | [List variants](#api-077)                                | F-03       |
| variants          | GET    | `/admin/variants/{id}`                             | Staff session          | variants.read                     | [Inspect variants](#api-078)                             | F-03       |
| variants          | POST   | `/admin/variants`                                  | Staff session          | variants.create                   | [Create variants](#api-079)                              | F-03       |
| variants          | PATCH  | `/admin/variants/{id}`                             | Staff session          | variants.update                   | [Edit variants](#api-080)                                | F-03       |
| categories        | GET    | `/categories`                                      | No                     | Public                            | [Browse categories](#api-081)                            | F-03       |
| categories        | GET    | `/categories/{slug}`                               | No                     | Public                            | [Open categories](#api-082)                              | F-03       |
| categories        | GET    | `/admin/categories`                                | Staff session          | categories.read                   | [List categories](#api-083)                              | F-03       |
| categories        | GET    | `/admin/categories/{id}`                           | Staff session          | categories.read                   | [Inspect categories](#api-084)                           | F-03       |
| categories        | POST   | `/admin/categories`                                | Staff session          | categories.create                 | [Create categories](#api-085)                            | F-03       |
| categories        | PATCH  | `/admin/categories/{id}`                           | Staff session          | categories.update                 | [Edit categories](#api-086)                              | F-03       |
| attributes        | GET    | `/admin/attributes`                                | Staff session          | attributes.read                   | [List attributes](#api-087)                              | F-03       |
| attributes        | GET    | `/admin/attributes/{id}`                           | Staff session          | attributes.read                   | [Inspect attributes](#api-088)                           | F-03       |
| attributes        | POST   | `/admin/attributes`                                | Staff session          | attributes.create                 | [Create attributes](#api-089)                            | F-03       |
| attributes        | PATCH  | `/admin/attributes/{id}`                           | Staff session          | attributes.update                 | [Edit attributes](#api-090)                              | F-03       |
| collections       | GET    | `/collections`                                     | No                     | Public                            | [Browse collections](#api-091)                           | F-03       |
| collections       | GET    | `/collections/{slug}`                              | No                     | Public                            | [Open collections](#api-092)                             | F-03       |
| collections       | GET    | `/admin/collections`                               | Staff session          | collections.read                  | [List collections](#api-093)                             | F-03       |
| collections       | GET    | `/admin/collections/{id}`                          | Staff session          | collections.read                  | [Inspect collections](#api-094)                          | F-03       |
| collections       | POST   | `/admin/collections`                               | Staff session          | collections.create                | [Create collections](#api-095)                           | F-03       |
| collections       | PATCH  | `/admin/collections/{id}`                          | Staff session          | collections.update                | [Edit collections](#api-096)                             | F-03       |
| size-guides       | GET    | `/size-guides`                                     | No                     | Public                            | [Browse size-guides](#api-097)                           | F-03       |
| size-guides       | GET    | `/admin/size-guides`                               | Staff session          | size-guides.read                  | [List size-guides](#api-098)                             | F-03       |
| size-guides       | GET    | `/admin/size-guides/{id}`                          | Staff session          | size-guides.read                  | [Inspect size-guides](#api-099)                          | F-03       |
| size-guides       | POST   | `/admin/size-guides`                               | Staff session          | size-guides.create                | [Create size-guides](#api-100)                           | F-03       |
| size-guides       | PATCH  | `/admin/size-guides/{id}`                          | Staff session          | size-guides.update                | [Edit size-guides](#api-101)                             | F-03       |
| suppliers         | GET    | `/admin/suppliers`                                 | Staff session          | suppliers.read                    | [List suppliers](#api-102)                               | F-05       |
| suppliers         | GET    | `/admin/suppliers/{id}`                            | Staff session          | suppliers.read                    | [Inspect suppliers](#api-103)                            | F-05       |
| suppliers         | POST   | `/admin/suppliers`                                 | Staff session          | suppliers.create                  | [Create suppliers](#api-104)                             | F-05       |
| suppliers         | PATCH  | `/admin/suppliers/{id}`                            | Staff session          | suppliers.update                  | [Edit suppliers](#api-105)                               | F-05       |
| suppliers         | GET    | `/admin/suppliers/{id}/purchases`                  | Staff session          | suppliers.read and purchases.read | [List supplier purchase history](#api-266)               | F-05       |
| purchases         | GET    | `/admin/purchases`                                 | Staff session          | purchases.read                    | [List purchases](#api-106)                               | F-05       |
| purchases         | GET    | `/admin/purchases/{id}`                            | Staff session          | purchases.read                    | [Inspect purchases](#api-107)                            | F-05       |
| purchases         | POST   | `/admin/purchases`                                 | Staff session          | purchases.create                  | [Create purchases](#api-108)                             | F-05       |
| purchases         | PATCH  | `/admin/purchases/{id}`                            | Staff session          | purchases.update                  | [Edit purchases](#api-109)                               | F-05       |
| purchases         | POST   | `/admin/purchases/{id}/confirm`                    | Staff session          | purchases.confirm                 | [Confirm a purchase draft](#api-267)                     | F-05       |
| inventory         | GET    | `/admin/inventory`                                 | Staff session          | inventory.read                    | [List inventory](#api-110)                               | F-06       |
| inventory         | GET    | `/admin/inventory/alerts`                          | Staff session          | inventory.read                    | [List threshold alerts](#api-268)                        | F-06       |
| inventory         | GET    | `/admin/inventory/{id}`                            | Staff session          | inventory.read                    | [Inspect inventory](#api-111)                            | F-06       |
| inventory         | PATCH  | `/admin/inventory/{id}`                            | Staff session          | inventory.update                  | [Edit inventory](#api-112)                               | F-06       |
| warehouses        | GET    | `/admin/warehouses`                                | Staff session          | warehouses.read                   | [List warehouses](#api-113)                              | F-06       |
| warehouses        | GET    | `/admin/warehouses/{id}`                           | Staff session          | warehouses.read                   | [Inspect warehouses](#api-114)                           | F-06       |
| warehouses        | POST   | `/admin/warehouses`                                | Staff session          | warehouses.create                 | [Create warehouses](#api-115)                            | F-06       |
| warehouses        | PATCH  | `/admin/warehouses/{id}`                           | Staff session          | warehouses.update                 | [Edit warehouses](#api-116)                              | F-06       |
| movements         | GET    | `/admin/movements`                                 | Staff session          | movements.read                    | [List movements](#api-117)                               | F-06       |
| movements         | GET    | `/admin/movements/{id}`                            | Staff session          | movements.read                    | [Inspect movements](#api-118)                            | F-06       |
| orders            | GET    | `/admin/orders`                                    | Staff session          | orders.read                       | [List orders](#api-119)                                  | F-09       |
| orders            | GET    | `/admin/orders/{id}`                               | Staff session          | orders.read                       | [Inspect orders](#api-120)                               | F-09       |
| payments          | GET    | `/admin/payments`                                  | Staff session          | payments.read                     | [List payments](#api-121)                                | F-10       |
| payments          | GET    | `/admin/payments/{id}`                             | Staff session          | payments.read                     | [Inspect payments](#api-122)                             | F-10       |
| shipping-methods  | GET    | `/shipping-methods`                                | No                     | Public                            | [Browse shipping-methods](#api-123)                      | F-11       |
| shipping-methods  | GET    | `/admin/shipping-methods`                          | Staff session          | shipping-methods.read             | [List shipping-methods](#api-124)                        | F-11       |
| shipping-methods  | GET    | `/admin/shipping-methods/{id}`                     | Staff session          | shipping-methods.read             | [Inspect shipping-methods](#api-125)                     | F-11       |
| shipping-methods  | POST   | `/admin/shipping-methods`                          | Staff session          | shipping-methods.create           | [Create shipping-methods](#api-126)                      | F-11       |
| shipping-methods  | PATCH  | `/admin/shipping-methods/{id}`                     | Staff session          | shipping-methods.update           | [Edit shipping-methods](#api-127)                        | F-11       |
| zones             | GET    | `/admin/zones`                                     | Staff session          | zones.read                        | [List zones](#api-128)                                   | F-11       |
| zones             | GET    | `/admin/zones/{id}`                                | Staff session          | zones.read                        | [Inspect zones](#api-129)                                | F-11       |
| zones             | POST   | `/admin/zones`                                     | Staff session          | zones.create                      | [Create zones](#api-130)                                 | F-11       |
| zones             | PATCH  | `/admin/zones/{id}`                                | Staff session          | zones.update                      | [Edit zones](#api-131)                                   | F-11       |
| shipments         | GET    | `/admin/shipments`                                 | Staff session          | shipments.read                    | [List shipments](#api-132)                               | F-11       |
| shipments         | GET    | `/admin/shipments/{id}`                            | Staff session          | shipments.read                    | [Inspect shipments](#api-133)                            | F-11       |
| shipments         | POST   | `/admin/shipments`                                 | Staff session          | shipments.create                  | [Create shipments](#api-134)                             | F-11       |
| returns           | GET    | `/admin/returns`                                   | Staff session          | returns.read                      | [List returns](#api-135)                                 | F-12       |
| returns           | GET    | `/admin/returns/{id}`                              | Staff session          | returns.read                      | [Inspect returns](#api-136)                              | F-12       |
| exchanges         | GET    | `/admin/exchanges`                                 | Staff session          | exchanges.read                    | [List exchanges](#api-137)                               | F-12       |
| exchanges         | GET    | `/admin/exchanges/{id}`                            | Staff session          | exchanges.read                    | [Inspect exchanges](#api-138)                            | F-12       |
| refunds           | GET    | `/admin/refunds`                                   | Staff session          | refunds.read                      | [List refunds](#api-139)                                 | F-12       |
| refunds           | GET    | `/admin/refunds/{id}`                              | Staff session          | refunds.read                      | [Inspect refunds](#api-140)                              | F-12       |
| pricing           | GET    | `/admin/pricing`                                   | Staff session          | pricing.read                      | [List pricing](#api-141)                                 | F-13       |
| pricing           | GET    | `/admin/pricing/{id}`                              | Staff session          | pricing.read                      | [Inspect pricing](#api-142)                              | F-13       |
| pricing           | POST   | `/admin/pricing`                                   | Staff session          | pricing.create                    | [Create pricing](#api-143)                               | F-13       |
| pricing           | PATCH  | `/admin/pricing/{id}`                              | Staff session          | pricing.update                    | [Edit pricing](#api-144)                                 | F-13       |
| coupons           | GET    | `/admin/coupons`                                   | Staff session          | coupons.read                      | [List coupons](#api-145)                                 | F-13       |
| coupons           | GET    | `/admin/coupons/{id}`                              | Staff session          | coupons.read                      | [Inspect coupons](#api-146)                              | F-13       |
| coupons           | POST   | `/admin/coupons`                                   | Staff session          | coupons.create                    | [Create coupons](#api-147)                               | F-13       |
| coupons           | PATCH  | `/admin/coupons/{id}`                              | Staff session          | coupons.update                    | [Edit coupons](#api-148)                                 | F-13       |
| promotions        | GET    | `/admin/promotions`                                | Staff session          | promotions.read                   | [List promotions](#api-149)                              | F-13       |
| promotions        | GET    | `/admin/promotions/{id}`                           | Staff session          | promotions.read                   | [Inspect promotions](#api-150)                           | F-13       |
| promotions        | POST   | `/admin/promotions`                                | Staff session          | promotions.create                 | [Create promotions](#api-151)                            | F-13       |
| promotions        | PATCH  | `/admin/promotions/{id}`                           | Staff session          | promotions.update                 | [Edit promotions](#api-152)                              | F-13       |
| taxes             | GET    | `/admin/taxes`                                     | Staff session          | taxes.read                        | [List taxes](#api-153)                                   | F-13       |
| taxes             | GET    | `/admin/taxes/{id}`                                | Staff session          | taxes.read                        | [Inspect taxes](#api-154)                                | F-13       |
| taxes             | POST   | `/admin/taxes`                                     | Staff session          | taxes.create                      | [Create taxes](#api-155)                                 | F-13       |
| taxes             | PATCH  | `/admin/taxes/{id}`                                | Staff session          | taxes.update                      | [Edit taxes](#api-156)                                   | F-13       |
| banners           | GET    | `/banners`                                         | No                     | Public                            | [Browse banners](#api-157)                               | F-14       |
| banners           | GET    | `/admin/banners`                                   | Staff session          | banners.read                      | [List banners](#api-158)                                 | F-14       |
| banners           | GET    | `/admin/banners/{id}`                              | Staff session          | banners.read                      | [Inspect banners](#api-159)                              | F-14       |
| banners           | POST   | `/admin/banners`                                   | Staff session          | banners.create                    | [Create banners](#api-160)                               | F-14       |
| banners           | PATCH  | `/admin/banners/{id}`                              | Staff session          | banners.update                    | [Edit banners](#api-161)                                 | F-14       |
| lookbooks         | GET    | `/lookbooks`                                       | No                     | Public                            | [Browse lookbooks](#api-162)                             | F-14       |
| lookbooks         | GET    | `/lookbooks/{reference}`                           | No                     | Public                            | [Open lookbooks](#api-163)                               | F-14       |
| lookbooks         | GET    | `/admin/lookbooks`                                 | Staff session          | lookbooks.read                    | [List lookbooks](#api-164)                               | F-14       |
| lookbooks         | GET    | `/admin/lookbooks/{id}`                            | Staff session          | lookbooks.read                    | [Inspect lookbooks](#api-165)                            | F-14       |
| lookbooks         | POST   | `/admin/lookbooks`                                 | Staff session          | lookbooks.create                  | [Create lookbooks](#api-166)                             | F-14       |
| lookbooks         | PATCH  | `/admin/lookbooks/{id}`                            | Staff session          | lookbooks.update                  | [Edit lookbooks](#api-167)                               | F-14       |
| media             | GET    | `/admin/media`                                     | Staff session          | media.read                        | [List media](#api-168)                                   | F-14       |
| media             | GET    | `/admin/media/{id}`                                | Staff session          | media.read                        | [Inspect media](#api-169)                                | F-14       |
| media             | POST   | `/admin/media`                                     | Staff session          | media.create                      | [Create media](#api-170)                                 | F-14       |
| reviews           | GET    | `/reviews`                                         | No                     | Public                            | [Browse reviews](#api-171)                               | F-15       |
| reviews           | GET    | `/admin/reviews`                                   | Staff session          | reviews.read                      | [List reviews](#api-172)                                 | F-15       |
| reviews           | GET    | `/admin/reviews/{id}`                              | Staff session          | reviews.read                      | [Inspect reviews](#api-173)                              | F-15       |
| audit             | GET    | `/admin/audit`                                     | Staff session          | audit.read                        | [List audit](#api-174)                                   | F-18       |
| audit             | GET    | `/admin/audit/{id}`                                | Staff session          | audit.read                        | [Inspect audit](#api-175)                                | F-18       |
| settings          | GET    | `/settings`                                        | No                     | Public                            | [Browse settings](#api-176)                              | F-18       |
| settings          | GET    | `/admin/settings`                                  | Staff session          | settings.read                     | [List settings](#api-177)                                | F-18       |
| settings          | GET    | `/admin/settings/{id}`                             | Staff session          | settings.read                     | [Inspect settings](#api-178)                             | F-18       |
| settings          | POST   | `/admin/settings`                                  | Staff session          | settings.create                   | [Create settings](#api-179)                              | F-18       |
| settings          | PATCH  | `/admin/settings/{id}`                             | Staff session          | settings.update                   | [Edit settings](#api-180)                                | F-18       |
| orders            | POST   | `/admin/orders/{id}/actions`                       | Staff session          | orders.transition                 | [Advance orders](#api-181)                               | F-09       |
| payments          | POST   | `/admin/payments/{id}/actions`                     | Staff session          | payments.transition               | [Advance payments](#api-182)                             | F-10       |
| shipments         | POST   | `/admin/shipments/{id}/actions`                    | Staff session          | shipments.transition              | [Advance shipments](#api-183)                            | F-11       |
| returns           | POST   | `/admin/returns/{id}/actions`                      | Staff session          | returns.transition                | [Advance returns](#api-184)                              | F-12       |
| exchanges         | POST   | `/admin/exchanges/{id}/actions`                    | Staff session          | exchanges.transition              | [Advance exchanges](#api-185)                            | F-12       |
| refunds           | POST   | `/admin/refunds/{id}/actions`                      | Staff session          | refunds.transition                | [Advance refunds](#api-186)                              | F-12       |
| reviews           | POST   | `/admin/reviews/{id}/actions`                      | Staff session          | reviews.transition                | [Advance reviews](#api-187)                              | F-15       |
| returns           | GET    | `/me/returns`                                      | Session                | Customer                          | [Read own returns](#api-188)                             | F-12       |
| exchanges         | GET    | `/me/exchanges`                                    | Session                | Customer                          | [Read own exchanges](#api-189)                           | F-12       |
| refunds           | GET    | `/me/refunds`                                      | Session                | Customer                          | [Read own refunds](#api-190)                             | F-12       |
| reviews           | GET    | `/me/reviews`                                      | Session                | Customer                          | [Read own reviews](#api-191)                             | F-15       |
| notifications     | GET    | `/me/notifications`                                | Session                | Signed in                         | [Read own notifications](#api-192)                       | F-16       |
| products          | PATCH  | `/admin/products/batch`                            | Staff session          | products.update                   | [Bulk edit products](#api-193)                           | F-03       |
| pricing           | PATCH  | `/admin/pricing/batch`                             | Staff session          | pricing.update                    | [Bulk edit pricing](#api-194)                            | F-13       |
| orders            | GET    | `/admin/orders/{id}/invoice`                       | Staff session          | orders.read                       | [Print invoice](#api-195)                                | F-09       |
| auth              | POST   | `/auth/resend`                                     | No                     | Public                            | [Send a replacement link](#api-196)                      | F-01       |
| shipping          | POST   | `/admin/shipments/{id}/sync`                       | Staff session          | shipping.sync                     | [Refresh tracking](#api-197)                             | F-11       |
| notifications     | GET    | `/admin/notifications`                             | Staff session          | notifications.read                | [List staff alerts](#api-198)                            | F-16       |
| payments          | GET    | `/admin/settlements`                               | Staff session          | payments.reconcile                | [List collections](#api-199)                             | F-10       |
| Web               | GET    | `/sitemap`                                         | No                     | Public                            | [List localized public URLs](#api-200)                   | F-19       |
| refunds           | POST   | `/admin/refunds`                                   | Staff session          | refunds.create                    | [Start paid cancellation refund](#api-201)               | F-12       |
| returns           | POST   | `/admin/returns`                                   | Staff session          | returns.create                    | [Record an assisted guest return](#api-202)              | F-12       |
| auth              | GET    | `/auth/csrf`                                       | No                     | Public                            | [Issue initial browser proof](#api-203)                  | F-01       |
| Admin             | GET    | `/auth/me`                                         | Session                | Signed in                         | [Resolve current account and effective grants](#api-204) | F-19       |
| supplier-payables | GET    | `/admin/supplier-payables`                         | Staff session          | supplier-payables.read            | [List supplier balances](#api-205)                       | F-05       |
| supplier-payables | GET    | `/admin/supplier-payables/entries`                 | Staff session          | supplier-payables.read            | [List payable and payment history](#api-206)             | F-05       |
| supplier-payables | POST   | `/admin/supplier-payables/invoices`                | Staff session          | supplier-payables.invoice         | [Record supplier invoice](#api-207)                      | F-05       |
| supplier-payables | POST   | `/admin/supplier-payables/payments`                | Staff session          | supplier-payables.pay             | [Record verified supplier payment](#api-208)             | F-05       |
| purchase-returns  | GET    | `/admin/purchase-returns`                          | Staff session          | purchase-returns.read             | [Find supplier returns](#api-209)                        | F-05       |
| purchase-returns  | GET    | `/admin/purchase-returns/{id}`                     | Staff session          | purchase-returns.read             | [Inspect supplier return](#api-210)                      | F-05       |
| purchase-returns  | POST   | `/admin/purchase-returns`                          | Staff session          | purchase-returns.create           | [Request supplier return](#api-211)                      | F-05       |
| purchase-returns  | POST   | `/admin/purchase-returns/{id}/actions`             | Staff session          | purchase-returns.transition       | [Review or complete supplier return](#api-212)           | F-05       |
| quality-control   | GET    | `/admin/quality-control/inspections`               | Staff session          | quality-control.read              | [List receipt inspections](#api-213)                     | F-06       |
| quality-control   | GET    | `/admin/quality-control/inspections/{id}`          | Staff session          | quality-control.read              | [Read inspection details](#api-214)                      | F-06       |
| quality-control   | POST   | `/admin/quality-control/inspections`               | Staff session          | quality-control.inspect           | [Start inspection](#api-215)                             | F-06       |
| quality-control   | POST   | `/admin/quality-control/inspections/{id}/complete` | Staff session          | quality-control.complete          | [Record inspection result](#api-216)                     | F-06       |
| inventory         | GET    | `/admin/inventory/damaged-stock`                   | Staff session          | inventory.read                    | [List damaged stock](#api-217)                           | F-06       |
| inventory         | POST   | `/admin/inventory/damaged-stock/actions`           | Staff session          | inventory.damage                  | [Record damaged stock or disposal](#api-218)             | F-06       |
| cart              | GET    | `/admin/abandoned-carts`                           | Staff session          | cart.recovery.read                | [List inactive baskets](#api-219)                        | F-07       |
| cart              | POST   | `/admin/abandoned-carts/{id}/remind`               | Staff session          | cart.recovery.send                | [Queue a recovery reminder](#api-220)                    | F-07       |
| cart              | POST   | `/cart/recover`                                    | Session or guest proof | Shopper                           | [Restore a recoverable cart](#api-221)                   | F-07       |
| fraud-prevention  | GET    | `/admin/risk-rules`                                | Staff session          | fraud-prevention.rules.read       | [List risk rule versions](#api-222)                      | F-09       |
| fraud-prevention  | POST   | `/admin/risk-rules`                                | Staff session          | fraud-prevention.rules.update     | [Create a rule version](#api-223)                        | F-09       |
| fraud-prevention  | PATCH  | `/admin/risk-rules/{id}`                           | Staff session          | fraud-prevention.rules.update     | [Activate or retire a rule](#api-224)                    | F-09       |
| fraud-prevention  | GET    | `/admin/risk-reviews`                              | Staff session          | fraud-prevention.review           | [List orders awaiting risk review](#api-225)             | F-09       |
| fraud-prevention  | GET    | `/admin/risk-reviews/{id}`                         | Staff session          | fraud-prevention.review           | [Read a risk assessment](#api-226)                       | F-09       |
| fraud-prevention  | POST   | `/admin/risk-reviews/{id}/actions`                 | Staff session          | fraud-prevention.decide           | [Approve or reject a flagged order](#api-227)            | F-09       |
| payments          | GET    | `/admin/cod-settlements`                           | Staff session          | payments.reconcile                | [List courier settlement statements](#api-228)           | F-10       |
| payments          | GET    | `/admin/cod-settlements/{id}`                      | Staff session          | payments.reconcile                | [Inspect courier statement matching](#api-229)           | F-10       |
| payments          | POST   | `/admin/cod-settlements`                           | Staff session          | payments.reconcile                | [Record courier statement](#api-230)                     | F-10       |
| payments          | POST   | `/admin/cod-settlements/{id}/reconcile`            | Staff session          | payments.reconcile                | [Match courier statement](#api-231)                      | F-10       |
| support           | GET    | `/me/support/tickets`                              | Session                | Customer                          | [List own support tickets](#api-232)                     | F-12       |
| support           | POST   | `/me/support/tickets`                              | Session                | Customer                          | [Open support ticket](#api-233)                          | F-12       |
| support           | GET    | `/me/support/tickets/{id}`                         | Session                | Customer                          | [Read ticket conversation](#api-234)                     | F-12       |
| support           | POST   | `/me/support/tickets/{id}/messages`                | Session                | Customer                          | [Reply to own ticket](#api-235)                          | F-12       |
| support           | GET    | `/admin/support/tickets`                           | Staff session          | support.read                      | [List staff ticket queue](#api-236)                      | F-12       |
| support           | GET    | `/admin/support/tickets/{id}`                      | Staff session          | support.read                      | [Read authorized conversation](#api-237)                 | F-12       |
| support           | POST   | `/admin/support/tickets/{id}/messages`             | Staff session          | support.reply                     | [Reply as staff](#api-238)                               | F-12       |
| support           | PATCH  | `/admin/support/tickets/{id}`                      | Staff session          | support.assign                    | [Assign or change ticket state](#api-239)                | F-12       |
| privacy           | GET    | `/me/privacy`                                      | Session                | Customer                          | [Read current privacy preferences](#api-240)             | F-02       |
| privacy           | PUT    | `/me/privacy/consents/{purpose}`                   | Session                | Customer                          | [Record consent preference](#api-241)                    | F-02       |
| privacy           | GET    | `/me/privacy/data-requests`                        | Session                | Customer                          | [List own personal data requests](#api-242)              | F-02       |
| privacy           | POST   | `/me/privacy/data-requests`                        | Session                | Customer                          | [Request data access or deletion](#api-243)              | F-02       |
| privacy           | GET    | `/me/privacy/data-requests/{id}/download`          | Session                | Customer                          | [Download prepared personal data](#api-244)              | F-02       |
| privacy           | GET    | `/me/privacy/data-requests/{id}/export`            | Session                | Customer                          | [Export scoped personal data](#api-274)                  | F-02       |
| privacy           | GET    | `/admin/consent-records`                           | Staff session          | privacy.read                      | [Review consent records](#api-245)                       | F-02       |
| privacy           | GET    | `/admin/privacy-requests`                          | Staff session          | privacy.review                    | [List personal data requests](#api-246)                  | F-02       |
| privacy           | GET    | `/admin/privacy-requests/{id}`                     | Staff session          | privacy.review                    | [Review request details](#api-247)                       | F-02       |
| privacy           | POST   | `/admin/privacy-requests/{id}/actions`             | Staff session          | privacy.resolve                   | [Resolve a verified request](#api-248)                   | F-02       |
| health            | GET    | `/admin/backup-runs`                               | Staff session          | backup.read                       | [List backup and restore verification results](#api-249) | F-18       |
| finance           | GET    | `/admin/finance/overview`                          | Staff session          | finance.read                      | [Review operational finance totals](#api-250)            | F-20       |
| finance           | GET    | `/admin/finance/cogs`                              | Staff session          | finance.read                      | [Read cost of goods sold](#api-251)                      | F-20       |
| finance           | GET    | `/admin/finance/inventory-valuation`               | Staff session          | finance.read                      | [Read inventory cost by condition](#api-252)             | F-20       |
| finance           | GET    | `/admin/finance/profit-loss`                       | Staff session          | finance.read                      | [Read operating profit and loss](#api-253)               | F-20       |
| finance           | GET    | `/admin/finance/postings`                          | Staff session          | finance.read                      | [List financial posting sources](#api-269)               | F-20       |
| finance           | GET    | `/admin/finance/events`                            | Staff session          | finance.read                      | [Trace posted financial events](#api-254)                | F-20       |
| expenses          | GET    | `/admin/expense-categories`                        | Staff session          | expenses.read                     | [List expense classifications](#api-255)                 | F-20       |
| expenses          | POST   | `/admin/expense-categories`                        | Staff session          | expenses.category                 | [Create expense category](#api-256)                      | F-20       |
| expenses          | PATCH  | `/admin/expense-categories/{id}`                   | Staff session          | expenses.category                 | [Edit expense classification](#api-257)                  | F-20       |
| expenses          | GET    | `/admin/expenses`                                  | Staff session          | expenses.read                     | [List expense records](#api-258)                         | F-20       |
| expenses          | GET    | `/admin/expenses/{id}`                             | Staff session          | expenses.read                     | [Read expense detail](#api-259)                          | F-20       |
| expenses          | POST   | `/admin/expenses`                                  | Staff session          | expenses.create                   | [Record draft expense](#api-260)                         | F-20       |
| expenses          | PATCH  | `/admin/expenses/{id}`                             | Staff session          | expenses.update                   | [Edit draft expense](#api-261)                           | F-20       |
| expenses          | POST   | `/admin/expenses/{id}/actions`                     | Staff session          | expenses.post                     | [Post or correct expense](#api-262)                      | F-20       |
| quality-control   | POST   | `/admin/quality-control/inspections/{id}/cancel`   | Staff session          | quality-control.inspect           | [Cancel incomplete inspection](#api-263)                 | F-06       |
| supplier-payables | GET    | `/admin/supplier-payables/invoices`                | Staff session          | supplier-payables.read            | [List matched supplier invoices](#api-264)               | F-05       |
| finance           | GET    | `/admin/finance/expense-report`                    | Staff session          | finance.read                      | [Summarize costs by expense category](#api-265)          | F-20       |

## 4. Endpoint Detail

Examples use synthetic data. All successful operations below return 200. IDs are UUIDs. Amounts are integer paisa. Locales are bn and en. Query fields are optional except search q, report dates and delivery location. Finance valuation is a current snapshot. All money is in paisa; signed totals can be negative. Report dates are YYYY-MM-DD. Action-specific fields below are conditional; other input fields are rejected. Date ranges include both endpoints in Asia/Dhaka. Sort by priceAsc, priceDesc, newest or bestSelling. Only the specified keys are accepted. PATCH accepts any nonempty writable subset. Inputs are required unless marked optional. Collection counts apply after filtering. A scoped retry key binds the actor, operation and body hash. Return the original result on an exact replay. A different body with the same key fails.

### API-001

**`POST /auth/register`** — Register a customer.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "email": "buyer@example.com",
  "password": "synthetic-test-only",
  "name": "Example Customer",
  "phone": "+8801700000000"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Require name, email, password and a Bangladesh mobile number. Accept the local or international phone format and store it as `+8801XXXXXXXXX`. Trim and lowercase email. Apply the password policy in DOC-12. Return the same acknowledgement on duplicate registration. A new account starts pending email verification. When the verification key is configured, the API persists the single-use proof digest and a delivery event in the account transaction.
- **Browser requests** — Configured customer origin and JSON preflight.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code                | Message                        | When                                          |
| ------ | ------------------- | ------------------------------ | --------------------------------------------- |
| 400    | INVALID_INPUT       | Check request fields           | Malformed parameter or payload                |
| 403    | ACCESS_DENIED       | Access denied                  | Origin is not the configured customer origin  |
| 429    | RATE_LIMITED        | Retry later                    | Attempt budget exhausted                      |
| 503    | SERVICE_UNAVAILABLE | Account service is unavailable | The API has no database connection configured |

### API-002

**`POST /auth/verify`** — Verify email.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "token": "synthetic-proof"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Consume an unexpired verification token once and activate the pending customer. Proofs expire after 24 hours. Invalid, expired and consumed proofs return the same error.
- **Browser requests** — Configured customer origin and JSON preflight.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code                | Message                        | When                                          |
| ------ | ------------------- | ------------------------------ | --------------------------------------------- |
| 400    | INVALID_INPUT       | Check request fields           | Malformed parameter or payload                |
| 403    | ACCESS_DENIED       | Access denied                  | Origin is not the configured customer origin  |
| 429    | RATE_LIMITED        | Retry later                    | Attempt budget exhausted                      |
| 503    | SERVICE_UNAVAILABLE | Account service is unavailable | The API has no database connection configured |

### API-003

**`POST /auth/login`** — Start customer session.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "email": "buyer@example.com",
  "password": "synthetic-test-only"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt"
}
```

- **Validation rules** — Check active customer credentials and set customer cookies. Require the configured storefront Origin and a valid CSRF proof.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code            | Message              | When                                      |
| ------ | --------------- | -------------------- | ----------------------------------------- |
| 400    | INVALID_INPUT   | Check request fields | Malformed parameter or payload            |
| 401    | UNAUTHENTICATED | Sign in again        | Credentials rejected or expired           |
| 403    | ACCESS_DENIED   | Access denied        | Untrusted origin or missing browser proof |
| 429    | RATE_LIMITED    | Retry later          | Attempt budget exhausted                  |

### API-004

**`POST /auth/staff/login`** — Start staff session.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "email": "buyer@example.com",
  "password": "synthetic-test-only"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt"
}
```

- **Validation rules** — Require an active staff account with a role grant and set staff cookies. Require the configured admin Origin and a valid CSRF proof.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code            | Message              | When                                      |
| ------ | --------------- | -------------------- | ----------------------------------------- |
| 400    | INVALID_INPUT   | Check request fields | Malformed parameter or payload            |
| 401    | UNAUTHENTICATED | Sign in again        | Credentials rejected or expired           |
| 403    | ACCESS_DENIED   | Access denied        | Untrusted origin or missing browser proof |
| 429    | RATE_LIMITED    | Retry later          | Attempt budget exhausted                  |

### API-005

**`POST /auth/refresh`** — Rotate session proof.

- **Auth / Role** — Refresh cookie · Refresh
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "expiresAt": "2027-01-01T00:15:00Z"
}
```

- **Validation rules** — Require a valid CSRF proof and rotate the refresh cookie within the current family. Reject reuse and revoke the affected family. Fetch a new CSRF proof before the next mutation.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code            | Message              | When                                  |
| ------ | --------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT   | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED   | Access denied        | Insufficient grant or ownership proof |
| 401    | UNAUTHENTICATED | Sign in again        | Credentials rejected or expired       |
| 429    | RATE_LIMITED    | Retry later          | Attempt budget exhausted              |

### API-006

**`POST /auth/logout`** — Revoke current session.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Require a valid CSRF proof, clear session cookies and revoke the current session family.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted              |

### API-007

**`POST /auth/forgot-password`** — Request password recovery.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "email": "buyer@example.com"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Respond identically for unknown accounts.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted       |

### API-008

**`POST /auth/reset-password`** — Replace forgotten password.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "token": "synthetic-proof",
  "password": "synthetic-test-only"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Consume recovery proof and revoke sessions and apply the password policy in DOC-12.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted       |

### API-009

**`POST /auth/password`** — Change password.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "currentPassword": "synthetic-old-only",
  "password": "synthetic-test-only"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Verify current password before revoking previous sessions and apply the password policy in DOC-12.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted              |

### API-010

**`GET /auth/sessions`** — List personal sessions.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "expiresAt": "2027-01-01T00:15:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Exclude session secrets.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted              |

### API-011

**`DELETE /auth/sessions/{id}`** — Revoke selected session.

- **Auth / Role** — Session · Signed in
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Only the session owner may revoke it.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |
| 429    | RATE_LIMITED  | Retry later          | Attempt budget exhausted              |

### API-012

**`GET /me`** — Read own profile.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "phone": "+8801700000000",
  "email": "buyer@example.com"
}
```

- **Validation rules** — Resolve current customer only.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message       | When                                  |
| ------ | ------------- | ------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied | Insufficient grant or ownership proof |

### API-013

**`PATCH /me`** — Update profile.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "phone": "+8801700000000",
  "locale": "bn"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "phone": "+8801700000000",
  "locale": "bn"
}
```

- **Validation rules** — Accept bn or en and a Bangladesh mobile number.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-014

**`GET /me/addresses`** — List saved addresses.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "street": "Road 4",
      "recipient": "Asha",
      "phone": "+8801700000000",
      "kind": "shipping",
      "isDefault": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Restrict to current customer.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-015

**`POST /me/addresses`** — Save an address.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "street": "Road 4",
  "recipient": "Asha",
  "phone": "+8801700000000",
  "kind": "shipping",
  "isDefault": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require an active upazila or thana with an active district and division. Keep one default per address kind; the first address of a kind becomes the default.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-016

**`PATCH /me/addresses/{id}`** — Change saved destination.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "street": "Road 4",
  "recipient": "Asha",
  "phone": "+8801700000000",
  "kind": "shipping",
  "isDefault": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Enforce ownership and validate the location chain. Switch the selected default atomically while preserving historical order snapshots.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-017

**`DELETE /me/addresses/{id}`** — Remove saved address.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Archive an owned address without changing previous order snapshots. If it was the default, promote the oldest remaining address of the same kind.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-018

**`GET /products/{slug}`** — Show garment details.

- **Auth / Role** — No · Public
- **Path parameters** — slug
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "name": "Shirt",
  "description": "Summer cotton",
  "options": {
    "size": ["M"],
    "color": ["Navy"]
  },
  "variants": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "sku": "SH-NV-M",
      "price": 100000,
      "options": { "size": "M", "color": "Navy" },
      "available": null
    }
  ],
  "images": ["https://example.com/shirt.webp"],
  "guide": {
    "unit": "cm",
    "rows": [{ "size": "M", "chest": 96 }]
  },
  "related": [],
  "price": 100000,
  "averageRating": null
}
```

- **Validation rules** — Return published garments, active priced variants, ordered image URLs and related products from shared categories or active collections. Select localized text with Accept-Language and default to English. The displayed price includes active sales. Availability and average rating are null until inventory and review data are connected.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record |

### API-019

**`GET /search`** — Find visible garments.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — q, listing, size, color, category, minPrice, maxPrice, available, sort, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "name": "Navy shirt",
      "price": 100000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — All selected options and effective price bounds must match the same active priced SKU. Category uses a slug. Price bounds are integer paisa. Supported sort values are `newest`, `price-asc`, `price-desc` and `sales`. Availability matches the same SKU as the other filters. Use `available=true` when a matching SKU has more sellable on-hand than reserved units in at least one active warehouse. Use `available=false` to match SKUs without free units in active warehouses.
- **Listings** — Use `listing=sale` for products with an active matching SKU whose discounted price is in effect. Sale windows include the start and exclude the end. The response price is the lowest matching sale price. Use `listing=new-arrivals` to page through visible products in descending publication order, with slug as the tie-breaker. New arrivals uses `sort=newest` and has no age cutoff. Use `listing=best-sellers` to show products with delivered sales for matching SKUs. `sort=sales` orders by delivered quantity, then publication date and slug. Checkout-backed delivered orders contribute units; confirmed and other unfinished orders are excluded.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-020

**`GET /search/suggestions`** — Suggest matching names.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "slug": "navy-shirt",
      "name": "Navy shirt"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Limit to ten published matches.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-021

**`POST /admin/inventory/adjustments`** — Record stock correction.

- **Auth / Role** — Staff session · inventory.adjust
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "stockId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "delta": 1,
  "reason": "Verified cycle count",
  "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "verifiedCount": { "reference": "COUNT-104", "quantity": 5 }
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "available": 5
}
```

- **Validation rules** — Require a nonzero signed delta, a reason and an existing lot of the selected stock. Preserve reserved units and the lot’s original receipt cost. For a positive correction, authorized staff attest to a verified count with its external reference and the absolute sellable count for that lot. The locked lot count plus delta must equal the attested count. A reference cannot be used twice for the same lot. Quarantined or damaged lots with no sellable units cannot be made sellable by a correction.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 409    | CONFLICT      | Refresh before retrying | Insufficient free stock               |

### API-022

**`POST /admin/inventory/transfers`** — Move stock between sites.

- **Auth / Role** — Staff session · inventory.transfer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "stockId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "targetId": "11db933b-f87d-4a12-b0b6-16febb171812",
  "quantity": 1,
  "reason": "Wrong size"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require distinct stock rows for the same SKU at active warehouses and enough free sellable units. Move lots oldest first, preserve original receipt identity and cost, and write paired movements under the returned transfer reference.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 409    | CONFLICT      | Refresh before retrying | Insufficient free stock               |

### API-023

**`POST /admin/purchases/{id}/receipts`** — Receive outstanding goods.

- **Auth / Role** — Staff session · purchases.receive
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "reference": "PO-101"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "status": "confirmed",
  "quarantineAdded": 1
}
```

- **Validation rules** — Require a confirmed purchase, its purchase line, an active warehouse and a unique receipt reference. Count must fit outstanding units. Post an owned receipt, its quarantined lot and the supplier liability from the frozen unit cost in one transaction. Amounts must fit the signed 64-bit paisa ledger. Partial receipts keep the purchase confirmed. The final receipt sets status to received.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record        |
| 409    | CONFLICT      | Refresh before retrying | Receipt exceeds remaining units       |

### API-024

**`GET /cart`** — Read current basket.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "subtotal": 100000
}
```

- **Validation rules** — Before the first add, return `id: null`, an empty `lines` array and zero subtotal. An opaque guest cookie identifies a server-side hash and expires after 30 days of inactivity; invalid or expired guest proof returns 403 and clears the cookie. Customer sessions use their own open cart. Sign-in merges valid guest lines once. Prices are calculated at read time. A discontinued line has `unitPrice: null` and `available: false`; a line with insufficient current stock or quantity over 999 also has `available: false`. Such lines require attention before checkout.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message       | When                                  |
| ------ | ------------- | ------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied | Insufficient grant or ownership proof |

### API-025

**`PUT /cart/items/{id}`** — Set variant quantity.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "quantity": 1
}
```

**Success response (200)**

```json
{
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "subtotal": 100000
}
```

- **Validation rules** — ID identifies an active priced variant of a published product. Quantity is an integer from 1 to 999, with at most 100 distinct variants per cart. Return current prices and availability without reserving stock. Guest writes require customer-origin CSRF proof; the first successful add creates an HttpOnly guest ownership cookie.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-026

**`DELETE /cart/items/{id}`** — Remove a variant.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — ID identifies a variant in this basket.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-027

**`POST /cart/merge`** — Merge guest basket.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "subtotal": 100000
}
```

- **Validation rules** — Sign-in automatically combines valid guest lines with the customer cart once. This endpoint also accepts a guest proof cookie and an `Idempotency-Key`, returning the recorded response for a retry within 24 hours. Reuse of a key with a different guest proof returns 409. An already-merged proof cannot be claimed by another customer. Merged quantities above 999 are preserved and flagged unavailable until reduced; no stock is reserved. The guest cookie is cleared after merge.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-028

**`GET /me/wishlist`** — Read saved garments.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — `page` (1–100,000, default 1), `limit` (1–100, default 20).

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "slug": "navy-shirt"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Owner only. Returns storefront-visible saved products newest first. Product names follow `Accept-Language` (`en` or `bn`).
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-029

**`PUT /me/wishlist/{id}`** — Save a garment.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "productId": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — ID is the UUID of a storefront-visible product. Send the customer origin and `X-CSRF-Token`.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-030

**`DELETE /me/wishlist/{id}`** — Remove favorite.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — ID is the product UUID. Deletes the caller’s link if present and returns 200 when the link is already absent. Send the customer origin and `X-CSRF-Token`.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-031

**`POST /checkout/quotes`** — Price current basket.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "address": {
    "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
    "recipient": "Asha",
    "street": "Road 4",
    "phone": "+8801700000000"
  },
  "methodId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "couponCode": "WELCOME"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "subtotal": 100000,
  "discount": 0,
  "tax": 0,
  "fee": 5000,
  "total": 105000,
  "coupon": { "code": "WELCOME", "applied": false },
  "expiresAt": "2027-01-01T00:15:00Z",
  "methods": ["cod"]
}
```

- **Validation rules** — Send a shopper CSRF proof and the customer origin. Provide exactly one of inline `address` or an owned shipping `addressId`. Discover eligible methods at `GET /shipping-methods?locationId=…` and send the selected `methodId`. The API checks current sellable stock and active SKU prices, snapshots the address and breakdown, and adds the selected delivery fee once. Quotes do not reserve stock. COD is available within the configured maximum. Optional `couponCode` is normalized and checked against the active window, eligible subtotal and committed usage. The optional `coupon` result reports whether it applied. Ineligible codes leave the discount at zero. Sale lines are excluded from the coupon base unless `CHECKOUT_ALLOW_COUPON_ON_SALE=true`. Coupon and tax amounts use the configured rounding. Tax applies after discount. Quotes do not consume a coupon use.
- **Idempotent?** Yes, supply `Idempotency-Key`. For 24 hours, replay returns the original quote including its original expiry. Use a fresh key to obtain a new quote.

**Errors**

| Status | Code          | Message                         | When                                                                                    |
| ------ | ------------- | ------------------------------- | --------------------------------------------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields            | Malformed parameter or payload                                                          |
| 403    | ACCESS_DENIED | Access denied                   | Insufficient grant or ownership proof                                                   |
| 409    | CONFLICT      | Refresh before retrying         | Basket empty, insufficient stock, ineligible delivery or payment, or changed retry body |
| 503    | UNAVAILABLE   | Checkout quotes are unavailable | Checkout policy is unconfigured or invalid                                              |

### API-032

**`POST /orders`** — Place order and hold units.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "quoteId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "provider": "cod",
  "visitKey": "65486633-2b46-4ff6-8bf4-cdbf394ea90d"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderNumber": "SH-104",
  "status": "confirmed",
  "total": 105000,
  "riskStatus": "pending"
}
```

- **Validation rules** — Send a shopper CSRF proof and the customer origin. Require an owned, unexpired quote. Reprice, snapshot, reserve and commit eligible coupon usage together. COD starts confirmed with risk status pending, an active stock hold and a pending BDT collection. Enabled bKash and SSLCommerz sandbox orders start in `awaiting_payment` with a timed stock hold. SSLCommerz is offered for totals from 10.00 to 500,000.00 BDT.
- **Visit attribution** — Optionally send the random UUIDv4 previously submitted to [API-049](#api-049). The first successful checkout links that visit to its order in the placement transaction. Missing, unknown or already-linked keys leave attribution empty for the new order.
- **Idempotent?** Yes, supply `Idempotency-Key`. Same-owner retries return the original order for 24 hours. Each quote can create only one order. Guest placement and replay issue an HttpOnly receipt cookie scoped to that order for 30 days.

**Errors**

| Status | Code          | Message                        | When                                                                                  |
| ------ | ------------- | ------------------------------ | ------------------------------------------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields           | Malformed parameter or payload                                                        |
| 403    | ACCESS_DENIED | Access denied                  | Insufficient grant or ownership proof                                                 |
| 409    | CONFLICT      | Refresh before retrying        | Quote expired, prices or stock changed, order state advanced, or provider unavailable |
| 503    | UNAVAILABLE   | Order placement is unavailable | Checkout policy is unconfigured or invalid                                            |

### API-033

**`GET /me/orders`** — List order history.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "orderNumber": "SH-104",
      "status": "pending",
      "total": 105000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Returns only the signed-in customer's orders, newest first. `page` defaults to 1 and `limit` defaults to 20 (maximum 100).
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-034

**`GET /orders/{id}`** — Read receipt and timeline.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderNumber": "SH-104",
  "status": "dispatched",
  "lines": [
    {
      "id": "fb1edf9a-d4f5-4b67-86fb-ec26ce4bbf43",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "total": 105000,
  "payment": {
    "id": "bdff4fa0-d776-4511-b6c4-d29075afaad6",
    "provider": "cod",
    "status": "pending",
    "amount": 105000,
    "currency": "BDT"
  },
  "events": [
    {
      "status": "confirmed",
      "createdAt": "2027-01-02T05:00:00.000Z"
    },
    {
      "status": "packed",
      "createdAt": "2027-01-02T06:00:00.000Z"
    },
    {
      "status": "dispatched",
      "createdAt": "2027-01-02T07:00:00.000Z"
    }
  ],
  "tracking": "TEST-104"
}
```

- **Validation rules** — Require the customer's session or the scoped guest receipt cookie. A preexisting guest order can exchange its still-valid original cart cookie for a scoped receipt cookie. A receipt cookie grants access only to its own order.
- **Timeline** — Events are oldest first with ISO 8601 timestamps. Events with the same timestamp are ordered by event ID. Responses use `Cache-Control: no-store`.
- **Payment** — The `payment` field contains the latest payment for this order or null when no record exists. A pending COD amount is due. Cancellation voids a pending COD record. Amounts are integer paisa and use a decimal string if they exceed JSON safe integer range.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-035

**`POST /orders/{id}/cancel`** — Cancel before dispatch.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "reason": "Wrong size"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Require storefront origin, CSRF proof and the same shopper ownership as [API-034](#api-034). The reason is required and limited to 500 characters. Confirmed or packed COD checkout orders with no active carrier booking and a pending collection are cancelled atomically, releasing holds and coupon redemption. Unpaid online checkout orders may also be cancelled when no initialization or disputed payment is in progress; pending attempts are voided and a subsequently verified late capture goes to review. For an independently verified online payment, the eligible order enters refund review; its hold remains active and its payment is blocked from packing until staff requests the refund through [API-201](#api-201). The acknowledgement does not confirm completed cancellation or provider payout. Active bookings, dispatched orders and payments with unrelated review reasons return 409. Carrier booking void remains separate.
- **Idempotent?** Yes. Replay the same Idempotency-Key and reason for 24 hours. A changed reason for the same key returns 409.

**Errors**

| Status | Code          | Message                 | When                                                 |
| ------ | ------------- | ----------------------- | ---------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                       |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof                |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                       |
| 409    | CONFLICT      | Refresh before retrying | Quote expired, stock changed or order state advanced |

### API-036

**`GET /orders/{id}/invoice`** — Read invoice.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "orderNumber": "SH-104",
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Cotton shirt",
      "sku": "SH-COTTON-M",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "address": {
    "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
    "recipient": "Asha",
    "street": "Road 4",
    "phone": "+8801700000000"
  },
  "subtotal": 100000,
  "discount": 0,
  "tax": 0,
  "fee": 5000,
  "total": 105000
}
```

- **Validation rules** — Use the same ownership checks and legacy guest cookie exchange as [API-034](#api-034). Checkout orders in `confirmed`, `packed`, `dispatched`, or `delivered` status are eligible. A missing or incomplete snapshot returns `404`.
- **Invoice data** — JSON for rendering and printing. The API uses the stored order address, SKU, product name, unit prices and totals in paisa. Historical lines can have a null name or SKU. Responses use `Cache-Control: no-store`.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-037

**`POST /payments/init`** — Create gateway session.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "provider": "bkash"
}
```

For `provider: "sslcommerz"`, also supply `billing` with `name`, `email`, `address`, `city`, a four-digit `postcode`, and a Bangladeshi mobile `phone`. The API sends billing data to the provider and retains a digest for retry comparison.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "url": "https://sandbox.payment.bkash.com/?paymentId=SANDBOX-EXAMPLE",
  "expiresAt": "2027-01-01T00:15:00Z"
}
```

- **Validation rules** — Require the storefront origin, CSRF proof and an owning session or the unexpired original guest cart cookie. The endpoint supports explicitly enabled bKash v2 and SSLCommerz v4 sandbox gateways. Use the stored BDT total and require a matching awaiting-payment order with a live stock hold. The response expiry is the order hold deadline. Payment confirmation follows [API-039](#api-039).
- **Idempotent?** Yes, supply Idempotency-Key. Replay the same key and billing details while the order and hold are eligible. A concurrent initiation or a changed key or SSLCommerz billing payload returns 409. An uncertain session outcome enters review.

**Errors**

| Status | Code          | Message                        | When                                                                                    |
| ------ | ------------- | ------------------------------ | --------------------------------------------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields           | Malformed parameter or payload                                                          |
| 403    | ACCESS_DENIED | Access denied                  | Insufficient grant or ownership proof                                                   |
| 409    | CONFLICT      | Refresh before retrying        | No eligible owned hold, initiation in progress or existing attempt with a different key |
| 503    | UNAVAILABLE   | Sandbox payment is unavailable | Provider unavailable, disabled, or response could not be validated                      |

### API-038

**`GET /payments/{id}`** — Read verified payment status.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "paid",
  "amount": 105000,
  "provider": "bkash"
}
```

- **Validation rules** — Resolve owner via order.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-039

**`POST /payments/{provider}/callback`** — Verify incoming payment.

**Implemented for bKash sandbox** — bKash v2 uses the hosted browser redirect `GET /payments/bkash/callback` with `paymentID`, `status`, and `signature` query parameters. A success redirect must match the saved success callback proof from Create Payment. Failure and cancellation redirects leave the order awaiting payment until its hold expires. The API uses authenticated Execute Payment once, then Query Payment for uncertain outcomes, and compares a completed response with the stored payment reference, order invoice, exact BDT total and transaction reference. A matching active hold becomes a confirmed order in the same transaction. A mismatch requires review and returns 409. A matching late capture goes to review without rebuilding the hold. An unavailable or incomplete verification returns 503. The shopper can read the result on the owned receipt in [API-034](#api-034).

**Implemented for SSLCommerz sandbox** — `POST /payments/sslcommerz/callback` accepts a form-encoded IPN with `tran_id` and `val_id`. The API checks `VALID` or `VALIDATED` using the authenticated Order Validation API, verifies both references, and compares the returned BDT amounts with the stored total. A verified high-risk capture confirms collection, flags the order for risk review, and keeps its stock reserved. A verified amount mismatch returns 409. An unrelated validation ID returns 403 without changing the order. The same verified notification returns 200 on retry. Unavailable validation returns 503.

- **Auth / Role** — Verified provider · Provider
- **Path parameters** — provider
- **Query parameters** — None

**Request body**

```json
{
  "reference": "PO-101",
  "eventId": "event-33",
  "status": "paid"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Validate at source. Serialize callback effects on the order row, including legacy orders without quotes. Concurrent replay creates one confirmation event. A transaction reference already recorded for another payment requires review (409). A verified capture after the hold becomes unavailable is acknowledged (200), retaining the transaction evidence with `status=review` and `reviewReason=hold_unavailable`; it never recreates reservations or confirms an expired order. Verification outages return 503 and remain retryable.
- **Idempotent?** Yes, duplicate provider events are acknowledged without replaying effects.

**Errors**

| Status | Code          | Message                 | When                           |
| ------ | ------------- | ----------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload |
| 403    | ACCESS_DENIED | Access denied           | Invalid provider proof         |
| 409    | CONFLICT      | Refresh before retrying | Amount or reference mismatch   |

### API-040

**`POST /admin/payments/{id}/settlements`** — Record a verified online payout.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "reference": "PO-101",
  "gross": 105000,
  "fee": 2000,
  "net": 103000,
  "settledAt": "2026-12-21T06:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require `payments.reconcile`, the staff origin, CSRF proof and `Idempotency-Key`. An operator supplies the verified external payout reference and timestamp; this endpoint records that evidence and does not fetch a provider statement. Only a `paid` bKash or SSLCommerz payment with independent verification, a transaction reference, BDT currency and no review reason is eligible. `gross` must equal its frozen amount and `fee + net`; amounts are nonnegative integer paisa and gross is positive. Use decimal strings beyond the safe JSON integer range. `settledAt` must include an offset and cannot be in the future. One immutable settlement per payment; the reference may label several payments in a payout batch. Same-key replay returns the stored ID; changed input, a new attempt to settle the same payment, COD, pending and review payments return 409. Save settlement, collection timestamp, staff audit and retry result atomically. A positive fee posts as a separate settlement fee debit dated by `settledAt`. This operation leaves earned revenue and COGS unchanged. COD collections use the courier statement workflow in T-105–107.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record        |
| 409    | CONFLICT      | Refresh before retrying | Amount or reference mismatch          |

### API-041

**`POST /shipping/{carrier}/callback`** — Record tracking update.

- **Auth / Role** — Verified provider · Provider
- **Path parameters** — carrier
- **Query parameters** — None

**Request body**

```json
{
  "tracking": "TEST-104",
  "eventId": "event-33",
  "status": "delivered"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Verify carrier and tracking, reject backward transitions.
- **Idempotent?** Yes, duplicate provider events are acknowledged without replaying effects.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Invalid provider proof                             |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-042

**`POST /returns`** — Request return.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "reason": "Wrong size"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require the customer origin, a customer session, CSRF proof and an owned order line. Use the `id` of the order line from the owned order receipt. Only delivered units within the configured window are eligible. The server excludes configured variants and units already committed to pending or completed claims. Rejected and cancelled claims release their allocations. Each claim reserves units against the oldest eligible deliveries under the order lock. A legacy line can use the first verified order-level delivery event when one delivered parcel contains all units of that line and is the order’s sole delivered parcel. Missing delivery evidence produces zero claimable units.
- **Eligibility read** — `GET /returns/eligibility/{lineId}` returns `{ lineId, claimableQuantity }` for the owning signed-in customer. It returns 403 for an unavailable or unowned line. Submission rechecks all quantities within the write transaction. Delivery dates are parcel-level and use an elapsed-day cutoff.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-043

**`POST /exchanges`** — Request replacement.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "reason": "Wrong size",
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require customer origin, CSRF, ownership and available delivered quantity under the same return policy and claim pool as API-042. Create the exchange and linked return atomically. The replacement must be a different active variant of the same product and its current effective item price must equal the original frozen unit price before discount and tax. The request does not hold replacement stock until staff reserve it after inspection.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-044

**`POST /refunds`** — Request repayment.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "returnId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reason": "Wrong size"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require customer origin, CSRF and ownership of an inspected return. Resolve the sole verified BDT capture matching the original order and derive merchandise and tax from the received quantity and frozen line totals. Shipping defaults to zero at request. Each inspected claim can open one refund. An active or fulfilled replacement makes its linked return unavailable for a second benefit.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-045

**`POST /reviews`** — Submit buyer rating.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "stars": 5,
  "body": "Fits as measured"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require a verified active customer, the customer origin, CSRF proof and Idempotency-Key. Allow one review per owned line with a verified delivered unit, stars 1 to 5, and 1–2000 characters of text. A legacy order-level delivery event is usable only for a fully delivered line from the sole delivered original parcel. Review status starts at pending.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-046

**`PATCH /reviews/{id}`** — Revise rating.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "stars": 5,
  "body": "Fits as measured"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require the verified owner, CSRF proof and Idempotency-Key. A successful edit creates a new moderation revision and resets status to pending.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-047

**`PATCH /me/preferences`** — Choose channels.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "emailEnabled": true,
  "smsEnabled": false,
  "inAppEnabled": true
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Require customer origin and CSRF to update any nonempty subset of the three boolean channels. GET returns the resolved values for the signed-in customer. Defaults are email and in-app enabled, and SMS disabled. Required account verification, recovery and security alerts remain enabled. SMS uses the registered customer contact and checks opt-in again before submission.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-048

**`PUT /me/notifications/{id}/read`** — Mark notice read.

- **Auth / Role** — Session · Signed in
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Require customer origin and CSRF. Mark an owned in-app notice read and preserve its original read timestamp on replay. An unavailable or unowned notice returns 404.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-049

**`POST /visits`** — Count a storefront visit.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "visitKey": "65486633-2b46-4ff6-8bf4-cdbf394ea90d"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Submit a random UUIDv4 once per visit. Browser calls use the configured storefront origin. The API stores the key and first observation timestamp without customer IDs or IP addresses. Use the same key in [API-032](#api-032) to attribute an order.
- **Idempotent?** Yes. Repeat the same `visitKey` to receive the same acknowledgement.

**Errors**

| Status | Code          | Message              | When                                               |
| ------ | ------------- | -------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied        | Browser origin is outside the storefront allowlist |
| 429    | RATE_LIMITED  | Too many requests    | Visit endpoint rate limit reached                  |

### API-050

**`GET /admin/reports/{kind}`** — Read sales, visit conversion, top products or customer activity.

- **Auth / Role** — Staff session · analytics.read
- **Path parameters** — kind
- **Query parameters** — from, to

**Request body** — None.

**Success response (200)**

```json
{
  "orders": 1,
  "grossReceipts": 90000,
  "refunds": 10000,
  "revenue": 80000,
  "series": [{ "date": "2027-01-01", "amount": 80000 }]
}
```

- **Implemented report** — `GET /admin/reports/sales?from=2027-01-01&to=2027-01-31` requires `analytics.read`. Both dates are inclusive local dates in Asia/Dhaka. Boundaries run from the opening local midnight through the instant before the following midnight after `to`. `orders` counts distinct orders with verified BDT receipts in the range. Online receipts use verified capture time and collected COD uses collection time. Confirmed refund amounts with provider evidence are deducted on refund completion day, including refunds for earlier captures. `revenue` and each series amount represent net receipts. Days with recorded movement appear in date order. Large paisa values are decimal strings.
- **Visit conversion** — `GET /admin/reports/conversion?from=2027-01-01&to=2027-01-31` uses the same grant and Dhaka calendar boundaries. The cohort uses the visit's first observation date. A converted visit has a linked successfully placed order, including an online order awaiting payment. The response contains `visits`, `convertedVisits`, `conversionRate` as a fraction from 0 to 1, and a `series` of observed dates with the same metrics. An empty cohort returns zero counts, a null rate and an empty series.
- **Top sellers** — `GET /admin/reports/products?from=2027-01-01&to=2027-01-31` ranks up to 10 products by ordered units across variants on orders placed within those Dhaka dates. Included orders are currently confirmed, packed, dispatched or delivered. This measures product demand and does not adjust for refunds. Sort ties by product ID. Each item contains `productId`, `slug` and `units` (a decimal string above the safe JSON integer range).
- **Customer activity** — `GET /admin/reports/customers?from=2027-01-01&to=2027-01-31` requires `analytics.read` and uses the same inclusive Dhaka dates. Returns `distinctBuyers`, `repeatOrders` and a daily `series` with the same metrics. Buyers are registered customers with confirmed, packed, dispatched or delivered orders placed during the period. A repeat order has an earlier eligible order from that customer, including orders before the report period. Period-wide distinct buyers count each customer once. Guest orders are excluded, and the response contains aggregate counts only. An empty period returns zero counts and an empty series.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-051

**`GET /health`** — Check process.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "ok": true
}
```

- **Validation rules** — No dependency details.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code        | Message             | When         |
| ------ | ----------- | ------------------- | ------------ |
| 503    | UNAVAILABLE | Service unavailable | Probe failed |

### API-052

**`GET /health/ready`** — Check required dependencies.

- **Auth / Role** — Service identity · Monitor
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "ok": true
}
```

- **Validation rules** — Authenticate the internal monitor with the configured readiness bearer token. Return a generic 503 when PostgreSQL or Redis is unavailable and omit connection details.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message             | When                                  |
| ------ | ------------- | ------------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied       | Insufficient grant or ownership proof |
| 503    | UNAVAILABLE   | Service unavailable | Probe failed                          |

### API-053

**`GET /admin/users`** — List users.

- **Auth / Role** — Staff session · users.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "email": "buyer@example.com",
      "roleIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-054

**`GET /admin/users/{id}`** — Inspect users.

- **Auth / Role** — Staff session · users.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "email": "buyer@example.com",
  "roleIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-055

**`POST /admin/users`** — Create users.

- **Auth / Role** — Staff session · users.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "email": "buyer@example.com",
  "roleIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Prevent privilege escalation and disabling the last admin.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-056

**`PATCH /admin/users/{id}`** — Edit users.

- **Auth / Role** — Staff session · users.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "email": "buyer@example.com",
  "roleIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require `users.update` and `roles.assign`. The actor must hold the permissions in both the current and proposed roles. Preserve at least one active staff account holding `roles.update`, `roles.assign` and `users.update`. Revoke the edited staff account’s sessions.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-057

**`GET /admin/roles`** — List roles.

- **Auth / Role** — Staff session · roles.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "permissions": ["products.read"]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-058

**`GET /admin/roles/{id}`** — Inspect roles.

- **Auth / Role** — Staff session · roles.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "permissions": ["products.read"]
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-059

**`POST /admin/roles`** — Create roles.

- **Auth / Role** — Staff session · roles.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "permissions": ["products.read"]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require `roles.create` and `roles.assign`. The actor may assign only permissions they hold.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-060

**`PATCH /admin/roles/{id}`** — Edit roles.

- **Auth / Role** — Staff session · roles.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "permissions": ["products.read"]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require `roles.update` and `roles.assign`. The actor must hold all current and proposed permissions. Preserve an effective active administrator and revoke sessions that use the edited role.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-061

**`GET /admin/permissions`** — List permissions.

- **Auth / Role** — Staff session · permissions.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "code": "roles.read",
      "description": "Read staff roles"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-062

**`GET /admin/permissions/{id}`** — Inspect permissions.

- **Auth / Role** — Staff session · permissions.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "code": "products.read",
  "description": "Read staff catalog"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-063

**`PATCH /admin/permissions/{id}`** — Edit permissions.

- **Auth / Role** — Staff session · permissions.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "description": "Read staff catalog"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Permission code is immutable.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-064

**`GET /admin/customers`** — List customers.

- **Auth / Role** — Staff session · customers.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "phone": "+8801700000000",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-065

**`GET /admin/customers/{id}`** — Inspect customers.

- **Auth / Role** — Staff session · customers.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "phone": "+8801700000000",
  "active": true,
  "orders": [
    {
      "number": "SH-104",
      "status": "confirmed"
    }
  ]
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-066

**`PATCH /admin/customers/{id}`** — Edit customers.

- **Auth / Role** — Staff session · customers.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "phone": "+8801700000000",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Status changes revoke disabled access.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-067

**`GET /locations`** — Browse locations.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — level, parentId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "code": "DHA",
      "level": "district",
      "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "level": "division",
  "parentId": null
}
```

- **Validation rules** — Return active locations with active ancestors. Filter by level or direct parent. Use `upazila` for both upazila and thana records. Omit parentId when requesting divisions.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-068

**`GET /admin/locations`** — List locations.

- **Auth / Role** — Staff session · locations.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "code": "DHA",
      "level": "district",
      "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-069

**`GET /admin/locations/{id}`** — Inspect locations.

- **Auth / Role** — Staff session · locations.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "code": "DHA",
  "level": "district",
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-070

**`POST /admin/locations`** — Create locations.

- **Auth / Role** — Staff session · locations.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "code": "DHA",
  "level": "district",
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Omit parentId for divisions and reject cycles.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-071

**`PATCH /admin/locations/{id}`** — Edit locations.

- **Auth / Role** — Staff session · locations.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "code": "DHA",
  "level": "district",
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Omit parentId for divisions and reject cycles.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-072

**`GET /products`** — Browse products.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — category, collection, sort, featured, sale, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "price": 100000,
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "available": true,
  "thumbnail": "https://example.com/shirt.webp"
}
```

- **Validation rules** — Publish only with an image and priced active SKU.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-073

**`GET /admin/products`** — List products.

- **Auth / Role** — Staff session · products.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "price": 100000,
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination. Search Bangla and English product names by token and preserve partial slug lookup.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-074

**`GET /admin/products/{id}`** — Inspect products.

- **Auth / Role** — Staff session · products.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "details": {
    "fit": "Regular"
  },
  "categoryIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "mediaIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "sizeGuideId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "featured": true,
  "status": "published"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-075

**`POST /admin/products`** — Create products.

- **Auth / Role** — Staff session · products.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "details": {
    "fit": "Regular"
  },
  "categoryIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "mediaIds": [],
  "sizeGuideId": null,
  "featured": true,
  "status": "draft"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate existing category IDs and update memberships atomically. This endpoint creates a draft. Supply mediaIds in display order to link validated uploads. Set sizeGuideId to an existing chart ID to link it, or null to remove the link. Omitting it when editing preserves the current link.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-076

**`PATCH /admin/products/{id}`** — Edit products.

- **Auth / Role** — Staff session · products.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "details": {
    "fit": "Regular"
  },
  "categoryIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "mediaIds": [],
  "sizeGuideId": null,
  "featured": true,
  "status": "published"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate existing category IDs and update memberships atomically. Publish only with linked image media and an active SKU with a price. Omit mediaIds to preserve attachments and status to preserve publication state. Use archived to retain history. Set sizeGuideId to an existing chart ID to link it, or null to remove the link. Omitting it when editing preserves the current link.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-077

**`GET /admin/variants`** — List variants.

- **Auth / Role** — Staff session · variants.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "sku": "SH-NV-M",
      "options": {
        "size": "M",
        "color": "Navy"
      },
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-078

**`GET /admin/variants/{id}`** — Inspect variants.

- **Auth / Role** — Staff session · variants.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "sku": "SH-NV-M",
  "options": {
    "size": "M",
    "color": "Navy"
  },
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-079

**`POST /admin/variants`** — Create variants.

- **Auth / Role** — Staff session · variants.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "sku": "SH-NV-M",
  "options": {
    "size": "M",
    "color": "Navy"
  },
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require configured size and color choices and a unique combination per product. Omit sku to generate one. Explicit SKUs are normalized to uppercase.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-080

**`PATCH /admin/variants/{id}`** — Edit variants.

- **Auth / Role** — Staff session · variants.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "sku": "SH-NV-M",
  "options": {
    "size": "M",
    "color": "Navy"
  },
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Keep the product identity fixed and validate the selected choices and unique combination. Omit sku to keep the current SKU, or supply an explicit replacement.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-081

**`GET /categories`** — Browse categories.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Optional parent must not form a loop.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-082

**`GET /categories/{slug}`** — Open categories.

- **Auth / Role** — No · Public
- **Path parameters** — slug
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "featured": true
}
```

- **Validation rules** — Optional parent must not form a loop.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record |

### API-083

**`GET /admin/categories`** — List categories.

- **Auth / Role** — Staff session · categories.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-084

**`GET /admin/categories/{id}`** — Inspect categories.

- **Auth / Role** — Staff session · categories.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "featured": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-085

**`POST /admin/categories`** — Create categories.

- **Auth / Role** — Staff session · categories.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "featured": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Optional parent must not form a loop.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-086

**`PATCH /admin/categories/{id}`** — Edit categories.

- **Auth / Role** — Staff session · categories.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "parentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "featured": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Optional parent must not form a loop.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-087

**`GET /admin/attributes`** — List attributes.

- **Auth / Role** — Staff session · attributes.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "choices": ["M", "L"]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-088

**`GET /admin/attributes/{id}`** — Inspect attributes.

- **Auth / Role** — Staff session · attributes.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "choices": ["M", "L"]
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-089

**`POST /admin/attributes`** — Create attributes.

- **Auth / Role** — Staff session · attributes.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "size",
  "choices": ["M", "L"]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require the size or color dimension and distinct choices. Keep choices referenced by active variants.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-090

**`PATCH /admin/attributes/{id}`** — Edit attributes.

- **Auth / Role** — Staff session · attributes.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "size",
  "choices": ["M", "L"]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require the size or color dimension and distinct choices. Keep choices referenced by active variants.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-091

**`GET /collections`** — Browse collections.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "items": [
        {
          "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "position": 1
        }
      ],
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z",
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Expose active collection windows with published products in position order. Browse lists featured collections first, then newer start times, with slug as the final sort key.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-092

**`GET /collections/{slug}`** — Open collections.

- **Auth / Role** — No · Public
- **Path parameters** — slug
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "items": [
    {
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z",
  "featured": true
}
```

- **Validation rules** — Expose active collection windows with published products in position order. Browse lists featured collections first, then newer start times, with slug as the final sort key.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record |

### API-093

**`GET /admin/collections`** — List collections.

- **Auth / Role** — Staff session · collections.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "items": [
        {
          "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "position": 1
        }
      ],
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z",
      "featured": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-094

**`GET /admin/collections/{id}`** — Inspect collections.

- **Auth / Role** — Staff session · collections.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "items": [
    {
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z",
  "featured": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-095

**`POST /admin/collections`** — Create collections.

- **Auth / Role** — Staff session · collections.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "items": [
    {
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z",
  "featured": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require existing published products, unique positions and an end time later than the start time. Update memberships atomically.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-096

**`PATCH /admin/collections/{id}`** — Edit collections.

- **Auth / Role** — Staff session · collections.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "items": [
    {
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z",
  "featured": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require existing published products, unique positions and an end time later than the start time. Update memberships atomically.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-097

**`GET /size-guides`** — Browse size-guides.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "unit": "cm",
      "rows": [
        {
          "size": "M",
          "chest": 96
        }
      ]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require one chart unit (cm or in), case-insensitively unique size rows and at least one positive numeric measurement per row.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-098

**`GET /admin/size-guides`** — List size-guides.

- **Auth / Role** — Staff session · size-guides.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "unit": "cm",
      "rows": [
        {
          "size": "M",
          "chest": 96
        }
      ]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-099

**`GET /admin/size-guides/{id}`** — Inspect size-guides.

- **Auth / Role** — Staff session · size-guides.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "unit": "cm",
  "rows": [
    {
      "size": "M",
      "chest": 96
    }
  ]
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-100

**`POST /admin/size-guides`** — Create size-guides.

- **Auth / Role** — Staff session · size-guides.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "unit": "cm",
  "rows": [
    {
      "size": "M",
      "chest": 96
    }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require one chart unit (cm or in), case-insensitively unique size rows and at least one positive numeric measurement per row.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-101

**`PATCH /admin/size-guides/{id}`** — Edit size-guides.

- **Auth / Role** — Staff session · size-guides.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "unit": "cm",
  "rows": [
    {
      "size": "M",
      "chest": 96
    }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require one chart unit (cm or in), case-insensitively unique size rows and at least one positive numeric measurement per row.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-102

**`GET /admin/suppliers`** — List suppliers.

- **Auth / Role** — Staff session · suppliers.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Blue Loom",
      "phone": "+8801700000000",
      "email": "buyer@example.com",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by name, phone or email before pagination. Results are ordered by name, then ID.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-103

**`GET /admin/suppliers/{id}`** — Inspect suppliers.

- **Auth / Role** — Staff session · suppliers.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Blue Loom",
  "phone": "+8801700000000",
  "email": "buyer@example.com",
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-104

**`POST /admin/suppliers`** — Create suppliers.

- **Auth / Role** — Staff session · suppliers.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Blue Loom",
  "phone": "+8801700000000",
  "email": "buyer@example.com",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require contact name, international phone, email and active status. Email is normalized to lowercase.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-105

**`PATCH /admin/suppliers/{id}`** — Edit suppliers.

- **Auth / Role** — Staff session · suppliers.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Blue Loom",
  "phone": "+8801700000000",
  "email": "buyer@example.com",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Accept one or more contact or status fields. Deactivation preserves purchase history.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-106

**`GET /admin/purchases`** — List purchases.

- **Auth / Role** — Staff session · purchases.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "reference": "PO-101",
      "lineItems": [
        {
          "id": "1687bb88-8a3e-48e3-b7b1-3d81745ff995",
          "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "quantity": 10,
          "cost": 60000
        }
      ],
      "status": "draft"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by reference and exact status before pagination. Results are ordered by creation time, newest first.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-107

**`GET /admin/purchases/{id}`** — Inspect purchases.

- **Auth / Role** — Staff session · purchases.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "PO-101",
  "lineItems": [
    {
      "id": "1687bb88-8a3e-48e3-b7b1-3d81745ff995",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 10,
      "cost": 60000
    }
  ],
  "status": "draft"
}
```

- **Validation rules** — Return the supplier, reference, status and stored cost lines for the purchase.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-108

**`POST /admin/purchases`** — Create purchases.

- **Auth / Role** — Staff session · purchases.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "PO-101",
  "lineItems": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 10,
      "cost": 60000
    }
  ],
  "status": "draft"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require an active supplier, a unique reference and 1 to 100 distinct existing SKU variants. Each line requires a positive integer quantity and a nonnegative unit cost in integer paisa. Use draft status or omit it.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                      |
| ------ | ------------- | ----------------------- | ----------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload            |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate reference or changed retry body |

### API-109

**`PATCH /admin/purchases/{id}`** — Edit purchases.

- **Auth / Role** — Staff session · purchases.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "PO-101",
  "lineItems": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 10,
      "cost": 60000
    }
  ],
  "status": "draft"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Replace the draft header and complete line set in one transaction. Apply the same supplier, reference, quantity and unit cost validation as on creation.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                                          |
| ------ | ------------- | ----------------------- | ------------------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                                |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof                         |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                                |
| 409    | CONFLICT      | Refresh before retrying | Non-draft purchase, duplicate reference or changed retry body |

### API-110

**`GET /admin/inventory`** — List inventory.

- **Auth / Role** — Staff session · inventory.read
- **Path parameters** — None
- **Query parameters** — q, warehouseId, variantId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "onHand": 5,
      "reserved": 1,
      "threshold": 2,
      "available": 4,
      "quarantine": 2,
      "damaged": 1
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "available": 4,
  "onHand": 5,
  "reserved": 1
}
```

- **Validation rules** — Filter authorized balances by warehouse, variant or SKU before pagination. Availability is sellable on-hand minus reserved. Totals cover all matching balances. Each balance includes quarantined and damaged counts summed from its receipt lots. These counts do not increase sellable availability.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-111

**`GET /admin/inventory/{id}`** — Inspect inventory.

- **Auth / Role** — Staff session · inventory.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "threshold": 2,
  "onHand": 5,
  "reserved": 1,
  "available": 4,
  "quarantine": 2,
  "damaged": 1
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-112

**`PATCH /admin/inventory/{id}`** — Edit inventory.

- **Auth / Role** — Staff session · inventory.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "threshold": 2
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Only threshold may change here. Balances change through movements.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record        |
| 409    | CONFLICT      | Refresh before retrying | Changed retry body                    |

### API-113

**`GET /admin/warehouses`** — List warehouses.

- **Auth / Role** — Staff session · warehouses.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Dhaka Stock",
      "code": "DHA",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by warehouse name or code before pagination. Results are ordered by code.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-114

**`GET /admin/warehouses/{id}`** — Inspect warehouses.

- **Auth / Role** — Staff session · warehouses.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Dhaka Stock",
  "code": "DHA",
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-115

**`POST /admin/warehouses`** — Create warehouses.

- **Auth / Role** — Staff session · warehouses.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Dhaka Stock",
  "code": "DHA",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require a unique code, a name and active status. Codes are normalized to uppercase.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-116

**`PATCH /admin/warehouses/{id}`** — Edit warehouses.

- **Auth / Role** — Staff session · warehouses.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Dhaka Stock",
  "code": "DHA",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Accept one or more warehouse fields. A warehouse with stock on hand cannot be deactivated.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-117

**`GET /admin/movements`** — List movements.

- **Auth / Role** — Staff session · movements.read
- **Path parameters** — None
- **Query parameters** — q, stockId, reference, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "stockId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "delta": 1,
      "reason": "Wrong size"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter authorized movements by stock, transfer reference or reason. Responses include kind, lot identity, receipt line and verified count when recorded.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-118

**`GET /admin/movements/{id}`** — Inspect movements.

- **Auth / Role** — Staff session · movements.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "stockId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "delta": 1,
  "reason": "Wrong size"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-119

**`GET /admin/orders`** — List orders.

- **Auth / Role** — Staff session · orders.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "orderNumber": "SH-104",
      "status": "pending",
      "total": 105000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-120

**`GET /admin/orders/{id}`** — Inspect orders.

- **Auth / Role** — Staff session · orders.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderNumber": "SH-104",
  "status": "pending",
  "lines": [
    {
      "id": "fb1edf9a-d4f5-4b67-86fb-ec26ce4bbf43",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "address": {
    "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
    "recipient": "Asha",
    "street": "Road 4",
    "phone": "+8801700000000"
  },
  "total": 105000,
  "payment": {
    "id": "bdff4fa0-d776-4511-b6c4-d29075afaad6",
    "provider": "cod",
    "status": "pending",
    "amount": 105000,
    "currency": "BDT"
  },
  "events": [
    {
      "status": "pending",
      "createdAt": "2027-01-02T05:00:00.000Z"
    }
  ]
}
```

- **Validation rules** — Require the `orders.read` grant. Return checkout orders and their stored shipping address. The address is null when a legacy snapshot is unavailable.
- **Timeline** — Events are oldest first with ISO 8601 timestamps. Events with the same timestamp are ordered by event ID. Responses use `Cache-Control: no-store`.
- **Collection** — The `payment` field matches [API-034](#api-034). Staff see it under the same `orders.read` grant as the order total.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-121

**`GET /admin/payments`** — List payments.

**Implemented backend** — List persisted gateway attempts and COD collection records. Search `q` across order number, payment reference and transaction reference before stable pagination. Status accepts `initializing`, `pending`, `paid`, `void` or `review`. Responses include `currency`, `transactionReference`, `reviewReason`, `verifiedAt`, `collectedAt` and a safe settlement summary; callback proofs and hosted URLs are excluded. COD remains pending until the delivered courier collection workflow verifies it.

- **Auth / Role** — Staff session · payments.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "amount": 105000,
      "provider": "bkash",
      "status": "pending",
      "reference": "PO-101"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-122

**`GET /admin/payments/{id}`** — Inspect payments.

**Implemented backend** — Return payment and collection status with verification timestamps, review reason and any online settlement summary. Enforce `payments.read`; callback proofs, session keys and hosted URLs are excluded.

- **Auth / Role** — Staff session · payments.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "amount": 105000,
  "provider": "bkash",
  "status": "pending",
  "reference": "PO-101"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-123

**`GET /shipping-methods`** — Browse shipping-methods.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — locationId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "zoneId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "carrier": "Pathao",
      "name": "Navy shirt",
      "fee": 5000,
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — `locationId` is required. Resolve the nearest mapped location in the active location path. Return active methods only when that zone is active; an inactive nearer zone blocks fallback. Prices are nonnegative integer paisa. Unmapped or inactive locations have no eligible methods.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-124

**`GET /admin/shipping-methods`** — List shipping-methods.

- **Auth / Role** — Staff session · shipping-methods.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "zoneId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "carrier": "Pathao",
      "name": "Navy shirt",
      "fee": 5000,
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-125

**`GET /admin/shipping-methods/{id}`** — Inspect shipping-methods.

- **Auth / Role** — Staff session · shipping-methods.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "zoneId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "carrier": "Pathao",
  "name": "Navy shirt",
  "fee": 5000,
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-126

**`POST /admin/shipping-methods`** — Create shipping-methods.

- **Auth / Role** — Staff session · shipping-methods.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "zoneId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "carrier": "Pathao",
  "name": "Navy shirt",
  "fee": 5000,
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Expose only eligible methods for the selected location.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-127

**`PATCH /admin/shipping-methods/{id}`** — Edit shipping-methods.

- **Auth / Role** — Staff session · shipping-methods.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "zoneId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "carrier": "Pathao",
  "name": "Navy shirt",
  "fee": 5000,
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Expose only eligible methods for the selected location.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-128

**`GET /admin/zones`** — List zones.

- **Auth / Role** — Staff session · zones.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "locationIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-129

**`GET /admin/zones/{id}`** — Inspect zones.

- **Auth / Role** — Staff session · zones.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "locationIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-130

**`POST /admin/zones`** — Create zones.

- **Auth / Role** — Staff session · zones.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "locationIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use each service area once.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-131

**`PATCH /admin/zones/{id}`** — Edit zones.

- **Auth / Role** — Staff session · zones.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "locationIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use each service area once.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-132

**`GET /admin/shipments`** — List shipments.

- **Auth / Role** — Staff session · shipments.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "carrier": "Manual",
      "tracking": "MANUAL-104",
      "status": "packed",
      "dispatchedAt": null,
      "lines": [
        {
          "orderLineId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "quantity": 1
        }
      ]
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require `shipments.read`. Search tracking or frozen order number before stable createdAt/ID pagination. Return warehouse, planned quantities and handover time; do not expose acquisition unit costs, payment proofs or handover evidence references.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-133

**`GET /admin/shipments/{id}`** — Inspect shipments.

- **Auth / Role** — Staff session · shipments.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "carrier": "Manual",
  "tracking": "MANUAL-104",
  "status": "packed",
  "dispatchedAt": null,
  "lines": [
    {
      "orderLineId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1
    }
  ]
}
```

- **Validation rules** — Require `shipments.read`. Return the persisted parcel plan and handover state, with legacy warehouse/plan data left null/empty rather than inferred. Costs and internal handover evidence are omitted.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-134

**`POST /admin/shipments`** — Create shipments.

- **Auth / Role** — Staff session · shipments.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "carrier": "Manual",
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "tracking": "MANUAL-104",
  "lines": [
    { "orderLineId": "11db933b-f87d-4a12-b0b6-16febb171810", "quantity": 1 }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Implemented for a staff-verified `Manual` reference; Pathao sandbox booking is also implemented as described below; Steadfast booking is also implemented as described below. Require staff origin, CSRF, `shipments.create`, Idempotency-Key, a packed order, cleared/approved risk and eligible frozen BDT payment. Specify an active warehouse, a nonempty tracking reference and unique owned order-line IDs with positive quantities. Quantities cannot exceed remaining permanent holds at that warehouse after subtracting other prepared parcel plans. Serialize with all order fulfillment changes; one line may be split across warehouses/parcels without double allocation. Planning changes no stock or cost. Legacy active shipments without warehouse/line evidence block further planning until reconciled; the API never guesses their allocation. Record an audit and stable retry result in the same transaction. A provider or reference uniqueness conflict returns 409.
  **Pathao sandbox booking** — Use `carrier: "Pathao"`, `recipientCityId`, `recipientZoneId`, optional `recipientAreaId`, and optional `itemWeight` (0.5–10 kg, default 0.5), plus the same order/warehouse/lines plan. Omit `tracking`; the provider supplies it. The server maps the warehouse to an authorized Pathao store and uses the frozen recipient name, phone and street (at least 10 characters). Staff must verify the courier location IDs and weight. Client-supplied amount, recipient overrides and store IDs are rejected. Credentials and warehouse/store mappings are explicit server configuration; only the sandbox host is supported.

**Steadfast booking** — Use `carrier: "Steadfast"` with the order, warehouse and lines plan. The server uses the configured merchant pickup warehouse and the frozen recipient, with a maximum 250-character street address. COD requires the exact frozen whole-taka total in one complete parcel. Prepaid parcels request zero collection. The shipment UUID becomes the Steadfast merchant invoice and the API returns it in `tracking`. Booking responses must contain matching invoice and consignment evidence. An uncertain response holds the parcel plan for review. See the [Steadfast merchant API integration](https://wordpress.org/plugins/steadfast-api/).

**REDX sandbox booking** — Use `carrier: "REDX"` with the shipment plan, `deliveryAreaId`, `deliveryArea`, `weightGrams` and `declaredValueTaka`. Staff supply the verified area, measured weight and declared parcel value. The server maps the warehouse to a configured pickup store and uses the frozen recipient and collection amount. COD requires one complete parcel and exact whole-taka collection. The server verifies the returned tracking ID and shipment UUID against independent parcel details before marking the booking packed. [REDX developer API](https://redx.com.bd/developer-api/).

COD must be an exact whole-taka amount and cover the complete order in one parcel from one warehouse, with no earlier parcel allocation or cost issue. Fractional-taka and split COD plans return 409 without booking or rounding. Prepaid parcels request BDT 0 and may split quantities normally. The provider's shipping fee does not change the frozen shopper amount.

The first transaction stores the plan, attempt and retry key. The provider call runs outside the database transaction, then its matching merchant reference and consignment are recorded. A successful response is `{ "id": "shipment UUID", "status": "packed", "tracking": "provider consignment" }`. Same-key retry never resubmits a courier order. Concurrent initialization or uncertain submission returns 409 on replay; timeout, malformed success, mismatched reference or duplicate consignment retains a `booking_review` plan and returns 503 initially. Known rejected requests mark the attempt cancelled/failed, release planning capacity and allow a new-key attempt. A current grant withdrawn during the external request denies the response while retaining known booking evidence for reconciliation.

A booking is not physical handover or delivery. See [API-183](#api-183) for independently verified recovery of an uncertain attempt and [API-197](#api-197) for tracking evidence. The [retained sandbox smoke evidence](evidence/2026-12-21-pathao-sandbox.md) records one real test booking and tracking query, separate from local transport fixtures.

- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                       | When                                               |
| ------ | ------------- | ----------------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields          | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied                 | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying       | Duplicate value, stale state or changed retry body |
| 404    | NOT_FOUND     | Record unavailable            | Unknown order                                      |
| 503    | UNAVAILABLE   | Shipping provider unavailable | Gateway disabled, rejected or unconfirmed booking  |

### API-135

**`GET /admin/returns`** — List returns.

- **Auth / Role** — Staff session · returns.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "reason": "Wrong size",
      "status": "requested"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require `returns.read`. Use `status=requested` for the approval queue. The optional `q` matches an order number or claim reason. Filter before oldest-first pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-136

**`GET /admin/returns/{id}`** — Inspect returns.

- **Auth / Role** — Staff session · returns.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "reason": "Wrong size",
  "status": "requested"
}
```

- **Validation rules** — Require `returns.read`. Detail includes the review reason and time when available, and the opaque contact evidence reference for staff-assisted guest claims.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-137

**`GET /admin/exchanges`** — List exchanges.

- **Auth / Role** — Staff session · exchanges.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "returnId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-138

**`GET /admin/exchanges/{id}`** — Inspect exchanges.

- **Auth / Role** — Staff session · exchanges.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "returnId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "pending"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-139

**`GET /admin/refunds`** — List refunds.

- **Auth / Role** — Staff session · refunds.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "paymentId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "amount": 105000,
      "status": "pending",
      "reason": "Wrong size"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "status": "requested"
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-140

**`GET /admin/refunds/{id}`** — Inspect refunds.

- **Auth / Role** — Staff session · refunds.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "paymentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "amount": 105000,
  "status": "pending",
  "reason": "Wrong size"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-141

**`GET /admin/pricing`** — List pricing.

- **Auth / Role** — Staff session · pricing.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "regular": 100000,
      "sale": 90000,
      "effective": 90000,
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-142

**`GET /admin/pricing/{id}`** — Inspect pricing.

- **Auth / Role** — Staff session · pricing.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "regular": 100000,
  "sale": 90000,
  "effective": 90000,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-143

**`POST /admin/pricing`** — Create pricing.

- **Auth / Role** — Staff session · pricing.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "regular": 100000,
  "sale": 90000,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use nonnegative integer paisa values. A sale requires an amount below regular and both timestamps. The sale starts inclusively and ends exclusively. Set sale and its dates to null to clear the window.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-144

**`PATCH /admin/pricing/{id}`** — Edit pricing.

- **Auth / Role** — Staff session · pricing.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "regular": 100000,
  "sale": 90000,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use nonnegative integer paisa values. A sale requires an amount below regular and both timestamps. The sale starts inclusively and ends exclusively. Set sale and its dates to null to clear the window.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-145

**`GET /admin/coupons`** — List coupons.

- **Auth / Role** — Staff session · coupons.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "code": "DHA",
      "rules": {
        "percent": 10
      },
      "maxUses": 100,
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-146

**`GET /admin/coupons/{id}`** — Inspect coupons.

- **Auth / Role** — Staff session · coupons.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "code": "DHA",
  "rules": {
    "percent": 10
  },
  "maxUses": 100,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-147

**`POST /admin/coupons`** — Create coupons.

- **Auth / Role** — Staff session · coupons.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "code": "DHA",
  "rules": {
    "percent": 10
  },
  "maxUses": 100,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require a unique uppercase code, a positive global cap and an active interval. Percent must be an integer from 1 to 100. An optional minimumSubtotal is expressed in integer paisa. Quote eligibility evaluates the current interval, subtotal and the committed redemption count supplied by checkout.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-148

**`PATCH /admin/coupons/{id}`** — Edit coupons.

- **Auth / Role** — Staff session · coupons.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "code": "DHA",
  "rules": {
    "percent": 10
  },
  "maxUses": 100,
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require a unique uppercase code, a positive global cap and an active interval. Percent must be an integer from 1 to 100. An optional minimumSubtotal is expressed in integer paisa. Quote eligibility evaluates the current interval, subtotal and the committed redemption count supplied by checkout.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-149

**`GET /admin/promotions`** — List promotions.

- **Auth / Role** — Staff session · promotions.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "rules": {
        "percent": 10
      },
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-150

**`GET /admin/promotions/{id}`** — Inspect promotions.

- **Auth / Role** — Staff session · promotions.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "rules": {
    "percent": 10
  },
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-151

**`POST /admin/promotions`** — Create promotions.

- **Auth / Role** — Staff session · promotions.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "rules": {
    "percent": 10
  },
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate interval and discount bounds.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-152

**`PATCH /admin/promotions/{id}`** — Edit promotions.

- **Auth / Role** — Staff session · promotions.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "rules": {
    "percent": 10
  },
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate interval and discount bounds.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-153

**`GET /admin/taxes`** — List taxes.

- **Auth / Role** — Staff session · taxes.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Navy shirt",
      "rateBp": 500,
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-154

**`GET /admin/taxes/{id}`** — Inspect taxes.

- **Auth / Role** — Staff session · taxes.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "rateBp": 500,
  "active": true
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-155

**`POST /admin/taxes`** — Create taxes.

- **Auth / Role** — Staff session · taxes.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "rateBp": 500,
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Rate between zero and 10000 basis points.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-156

**`PATCH /admin/taxes/{id}`** — Edit taxes.

- **Auth / Role** — Staff session · taxes.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Navy shirt",
  "rateBp": 500,
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Rate between zero and 10000 basis points.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-157

**`GET /banners`** — Browse banners.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1,
      "target": "/products/navy-shirt",
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Use a single-slash internal path and uploaded media. Public browse returns active banners in position order with their image URL and alt text.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-158

**`GET /admin/banners`** — List banners.

- **Auth / Role** — Staff session · banners.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1,
      "target": "/products/navy-shirt",
      "startsAt": "2027-01-01T00:00:00Z",
      "endsAt": "2027-02-01T00:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-159

**`GET /admin/banners/{id}`** — Inspect banners.

- **Auth / Role** — Staff session · banners.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "position": 1,
  "target": "/products/navy-shirt",
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-160

**`POST /admin/banners`** — Create banners.

- **Auth / Role** — Staff session · banners.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "position": 1,
  "target": "/products/navy-shirt",
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use a single-slash internal path and uploaded media. Public browse returns active banners in position order with their image URL and alt text.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-161

**`PATCH /admin/banners/{id}`** — Edit banners.

- **Auth / Role** — Staff session · banners.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "position": 1,
  "target": "/products/navy-shirt",
  "startsAt": "2027-01-01T00:00:00Z",
  "endsAt": "2027-02-01T00:00:00Z"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Use a single-slash internal path and uploaded media. Public browse returns active banners in position order with their image URL and alt text.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-162

**`GET /lookbooks`** — Browse lookbooks.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "lookItems": [
        {
          "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "position": 1
        }
      ],
      "status": "published"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Return published lookbooks with at least one visible product. Omit links to products that are no longer visible.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-163

**`GET /lookbooks/{reference}`** — Open lookbooks.

- **Auth / Role** — No · Public
- **Path parameters** — reference
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "lookItems": [
    {
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "status": "published"
}
```

- **Validation rules** — Return published lookbooks with at least one visible product. Omit links to products that are no longer visible.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record |

### API-164

**`GET /admin/lookbooks`** — List lookbooks.

- **Auth / Role** — Staff session · lookbooks.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "slug": "navy-shirt",
      "names": {
        "en": "Shirt",
        "bn": "শার্ট"
      },
      "lookItems": [
        {
          "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
          "position": 1
        }
      ],
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "status": "published"
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-165

**`GET /admin/lookbooks/{id}`** — Inspect lookbooks.

- **Auth / Role** — Staff session · lookbooks.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "lookItems": [
    {
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "status": "published"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-166

**`POST /admin/lookbooks`** — Create lookbooks.

- **Auth / Role** — Staff session · lookbooks.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "lookItems": [
    {
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "status": "pending"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — A pending lookbook may reference draft products. Publishing requires validated uploaded media and visible products for all looks. The authorized publish action approves the selected images.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-167

**`PATCH /admin/lookbooks/{id}`** — Edit lookbooks.

- **Auth / Role** — Staff session · lookbooks.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "slug": "navy-shirt",
  "names": {
    "en": "Shirt",
    "bn": "শার্ট"
  },
  "lookItems": [
    {
      "mediaId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "position": 1
    }
  ],
  "status": "pending"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — A pending lookbook may reference draft products. Publishing requires validated uploaded media and visible products for all looks. The authorized publish action approves the selected images.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-168

**`GET /admin/media`** — List media.

- **Auth / Role** — Staff session · media.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "url": "https://example.com/test",
      "altText": "Navy cotton shirt"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-169

**`GET /admin/media/{id}`** — Inspect media.

- **Auth / Role** — Staff session · media.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "url": "https://example.com/test",
  "altText": "Navy cotton shirt"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-170

**`POST /admin/media`** — Create media.

- **Auth / Role** — Staff session · media.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "source": "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA",
  "altText": "Navy cotton shirt"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Verify JPEG, PNG or WebP bytes up to 5 MiB and reject animated or oversized images. Generate metadata-free WebP display and thumbnail renditions. Example data is abbreviated.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-171

**`GET /reviews`** — Browse reviews.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — productId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "stars": 5,
      "body": "Fits as measured"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Requires a product UUID. Public listings include only approved reviews for a currently visible product. The product detail average uses the same approved set and returns null when no reviews are approved.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-172

**`GET /admin/reviews`** — List reviews.

- **Auth / Role** — Staff session · reviews.read
- **Path parameters** — None
- **Query parameters** — q, status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "stars": 5,
      "body": "Fits as measured"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "status": "pending"
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-173

**`GET /admin/reviews/{id}`** — Inspect reviews.

- **Auth / Role** — Staff session · reviews.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "productId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "stars": 5,
  "body": "Fits as measured",
  "status": "pending"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-174

**`GET /admin/audit`** — List audit.

- **Auth / Role** — Staff session · audit.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "actor": "Staff",
      "actorId": "739d02ea-51a7-4fa1-95fd-28eb6dc0f850",
      "createdAt": "2026-12-18T12:00:00Z",
      "action": "setting.update",
      "target": "settings/94496ed1-8cb1-40fe-8c68-6ea8e635aa4a",
      "reason": "Store setting changed"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-175

**`GET /admin/audit/{id}`** — Inspect audit.

- **Auth / Role** — Staff session · audit.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "actor": "Staff",
  "actorId": "739d02ea-51a7-4fa1-95fd-28eb6dc0f850",
  "createdAt": "2026-12-18T12:00:00Z",
  "action": "setting.update",
  "target": "settings/94496ed1-8cb1-40fe-8c68-6ea8e635aa4a",
  "reason": "Store setting changed"
}
```

- **Validation rules** — Restrict access to permitted records.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-176

**`GET /settings`** — Browse settings.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "key": "shipping-policy",
      "value": {
        "en": "Delivery areas",
        "bn": "ডেলিভারি এলাকা"
      },
      "public": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "public": true
}
```

- **Validation rules** — Return only published allowlisted keys with valid data: `store-name`, `support-contact`, `shipping-policy`, `return-policy`, `privacy-policy` and `terms-and-conditions`. Keep credentials outside settings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-177

**`GET /admin/settings`** — List settings.

- **Auth / Role** — Staff session · settings.read
- **Path parameters** — None
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "key": "shipping-policy",
      "value": {
        "en": "Delivery areas",
        "bn": "ডেলিভারি এলাকা"
      },
      "public": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Apply staff scope before pagination and keep secrets outside settings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-178

**`GET /admin/settings/{id}`** — Inspect settings.

- **Auth / Role** — Staff session · settings.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "key": "shipping-policy",
  "value": {
    "en": "Delivery areas",
    "bn": "ডেলিভারি এলাকা"
  },
  "public": true
}
```

- **Validation rules** — Restrict access to permitted records and keep secrets outside settings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-179

**`POST /admin/settings`** — Create settings.

- **Auth / Role** — Staff session · settings.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "key": "shipping-policy",
  "value": {
    "en": "Delivery areas",
    "bn": "ডেলিভারি এলাকা"
  },
  "public": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate each key against its value schema. Public keys may be saved as private drafts. `default-notification-channels` accepts `email` and `sms` boolean fields and is always private. Keep credentials outside settings.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-180

**`PATCH /admin/settings/{id}`** — Edit settings.

- **Auth / Role** — Staff session · settings.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "key": "shipping-policy",
  "value": {
    "en": "Delivery areas",
    "bn": "ডেলিভারি এলাকা"
  },
  "public": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Validate each key against its value schema. Public keys may be saved as private drafts. `default-notification-channels` accepts `email` and `sms` boolean fields and is always private. Keep credentials outside settings.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-181

**`POST /admin/orders/{id}/actions`** — Advance orders.

- **Auth / Role** — Staff session · orders.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "cancel",
  "reason": "Duplicate order"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "cancelled"
}
```

- **Validation rules** — Require staff origin, CSRF, `orders.transition`, a nonempty reason and Idempotency-Key. `cancel` uses the rules in [API-035](#api-035) and returns `refund_review_pending` for eligible online payments. `pack` changes a confirmed order to `packed` only when risk is `cleared` or `approved`, there is no active carrier booking or cost issue, every line has its full permanent stock hold, and the frozen BDT payment is either COD due or independently verified online paid with no review reason. A risk approval alone cannot bypass payment or stock checks. Packing, its timeline event, audit and replay record commit atomically under the order lock. Current session and permission are rechecked for packing and cancellation retries. Dispatch and carrier handover follow T-082.
- **Idempotent?** Yes. Replay the same Idempotency-Key and reason for 24 hours. A changed reason for the same key returns 409.

**Errors**

| Status | Code          | Message                 | When                                                 |
| ------ | ------------- | ----------------------- | ---------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                       |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof                |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                       |
| 409    | CONFLICT      | Refresh before retrying | Quote expired, stock changed or order state advanced |

### API-182

**`POST /admin/payments/{id}/actions`** — Advance payments.

- **Auth / Role** — Staff session · payments.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "verify",
  "reason": "Manual review"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "paid"
}
```

- **Validation rules** — Allowed actions by state and specific grant: verify, flag, resolve. Require sellable count on inspection and verified external proof before financial success.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record        |
| 409    | CONFLICT      | Refresh before retrying | Amount or reference mismatch          |

### API-183

**`POST /admin/shipments/{id}/actions`** — Advance shipments.

- **Auth / Role** — Staff session · shipments.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "dispatch",
  "reason": "Parcel handed over",
  "evidenceReference": "HANDOVER-104"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "dispatched"
}
```

- **Validation rules** — Implemented actions are `dispatch`, `cancel`, `reconcile-booking`, `start-rto`, `inspect-rto` and `deliver`. Dispatch supports prepared Manual parcels and independently booked Pathao, Steadfast or REDX parcels; cancel remains Manual-only because a local state change cannot void an external booking. Require staff origin, CSRF, `shipments.transition`, Idempotency-Key and a nonempty reason; dispatch additionally requires a staff-verified `evidenceReference`. Lock order before shipment, recheck session/grant, risk, frozen payment, permanent holds and active warehouse, and use the saved parcel plan. Dispatch calls the existing FIFO cost service with the same transaction client, consuming only that parcel’s held quantities and storing original receipt-lot costs, stock movements, handover reference/time, audit and retry result atomically. Each parcel becomes dispatched; the order stays packed during partial handover and becomes dispatched once all ordered sale units are issued. No earned revenue or COGS is posted before delivery. Cancel is allowed only before handover/cost issues; it releases the parcel plan while preserving the order stock hold. Same-key replay is stable, changed input returns 409, and a fresh attempt to re-dispatch or cancel an issued parcel returns 409. Legacy parcels lacking warehouse/line evidence cannot dispatch. Pathao tracking evidence is available in API-197. Provider void and loss remain separate tasks.
  **Uncertain Pathao booking recovery** — Submit `{ "action": "reconcile-booking", "reason": "Merchant dashboard checked", "tracking": "provider consignment" }` with `shipments.transition`. It applies to a review attempt, or an initialization older than 60 seconds. The server independently queries Pathao and requires that both consignment and merchant reference match this shipment UUID before attaching the booking. Current session/grant, row locks and replay checks apply. A wrong reference or unavailable verification changes no record. The operation never sends another create-order request. A successful response includes id, packed status and tracking. Known external evidence is preserved even if the original interrupted request later resumes.

**Steadfast recovery** — Use the shipment UUID as `tracking` with the same reconciliation action. The server queries delivery status by merchant invoice and confirms a recognized status before attaching the booking. Recovery never submits another booking.

**REDX recovery** — Use the provider tracking ID from the sandbox merchant dashboard. The server requires an exact match of both tracking ID and local shipment UUID before attaching the booking. Recovery only reads parcel details.

**Verified delivery** — Submit `deliver` with `reason`, the staff-verified proof reference in `evidenceReference`, and the carrier's `deliveredAt` timestamp with an offset. Require `shipments.transition`, the staff origin, CSRF and Idempotency-Key. Only dispatched parcels with complete matching FIFO cost issues are eligible. The evidence time must be at or after handover and at or before the current time. Delivery records the parcel and immutable cost issue COGS plus the delivered share of frozen merchandise net of discounts. When every original unit is delivered, post the shipping charge once and queue the order delivery notice. A mixed delivered and inspected RTO order becomes partially returned. A delivered replacement completes its exchange and posts its additional original cost without new sales revenue. The operation records no COD collection or settlement fee. Same-key replay returns the recorded result. Staff verify the proof before submission. A tracking observation alone does not post delivery.

**Return to origin** — Submit `start-rto` with `reason` and `evidenceReference` for a dispatched or failed parcel after verifying carrier evidence. Stock remains unavailable. Warehouse staff with both `shipments.transition` and `quality-control.inspect` can read the issued quantities and lot IDs at `GET /api/v1/admin/shipments/{id}/return-inspection` and submit `inspect-rto` with receipt evidence and an `issues` array of `{ costIssueId, sellable, damaged }`. The quantities must account for every issued unit. Saleable units return to availability at the original warehouse and damaged units remain unavailable, both at original cost. The transaction writes condition movements, audit and retry evidence. No sales or COGS event is generated. A fully returned order becomes `returned` and an outstanding COD collection is voided. An order whose parcels account for all units through both delivery and return becomes `partially_returned`. An online payment gets an order event for refund review; provider refunds follow the separate refund workflow. Legacy shipments without handover, warehouse or FIFO evidence require reconciliation. Partial physical receipts and verified loss use separate workflows.

- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                       | When                                                                |
| ------ | ------------- | ----------------------------- | ------------------------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields          | Malformed parameter or payload                                      |
| 403    | ACCESS_DENIED | Access denied                 | Insufficient grant or ownership proof                               |
| 404    | NOT_FOUND     | Record unavailable            | Missing or inaccessible record                                      |
| 409    | CONFLICT      | Refresh before retrying       | Duplicate value, stale state or changed retry body                  |
| 503    | UNAVAILABLE   | Shipping provider unavailable | Reconciliation requires available independent provider verification |

### API-184

**`POST /admin/returns/{id}/actions`** — Advance returns.

- **Auth / Role** — Staff session · returns.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "inspect",
  "reason": "Received and inspected",
  "sellable": 1,
  "damaged": 0,
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "inspected"
}
```

- **Approval or rejection** — `approve` and `reject` are available for a requested claim. Require staff origin, CSRF proof, `returns.transition`, Idempotency-Key and a reason. Approval checks the saved allocation still covers all units in delivered parcels. Rejection releases claimable capacity. Review evidence and audit write in the same transaction.
- **Receipt** — Submit `receive` with `receivedQuantity` and a reason for an approved claim. It records once and accepts a physical count between one and the claimed quantity. A short receipt preserves the original claim and the actual received count for reconciliation.
- **Inspection** — Submit `inspect` with `sellable`, `damaged`, `warehouseId` and a reason after receipt. Require both `returns.transition` and `quality-control.inspect`. The warehouse must be active and counts must equal `receivedQuantity`. Warehouse, receipt and inspection details are recorded with audit evidence. Inspection links received quantities and conditions to original sale cost issues in delivery and FIFO lot order under the order lock. A legacy parcel without original issue evidence can be inspected with `costLinkStatus: "unavailable"` and no inferred costs. Staff detail includes cost issue IDs and quantities. A linked inspection recovers stock at the inspection warehouse with original lot provenance. Sellable units become available and damaged units remain unavailable. Previously posted COGS is reversed up to its original amount. For an earlier linked inspection without recorded stock recovery, use `recover-cost` with a reason and the same inspection grants. Audit, movements, reversals and replay results commit atomically.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-185

**`POST /admin/exchanges/{id}/actions`** — Advance exchanges.

- **Auth / Role** — Staff session · exchanges.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "reserve",
  "reason": "Replacement ready",
  "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "reserved"
}
```

- **Validation rules** — Require staff origin, CSRF, `exchanges.transition`, Idempotency-Key and a reason. Reserve a requested replacement after its linked return is inspected. Recheck same-product price parity and use the actual received quantity. Lock active warehouse stock and reserve only available units. `reject` closes a requested or reserved exchange and releases any active replacement hold. Submit `dispatch` with `reason`, `tracking` and `evidenceReference` after verified manual carrier handover. It consumes the replacement hold, records FIFO issues with role `replacement` and links a dispatched parcel to the exchange. Same-key replay returns the saved parcel and tracking. Staff exchange detail links the replacement shipment to the original return cost links through its claim. Record verified replacement delivery through [API-183](#api-183) to complete the exchange and recognize its additional cost.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-186

**`POST /admin/refunds/{id}/actions`** — Advance refunds.

- **Auth / Role** — Staff session · refunds.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "verify",
  "reason": "Provider confirmed",
  "reference": "RF-104",
  "sourceReference": "ORIGINAL-CAPTURE-012",
  "merchandiseCredit": 100000,
  "shippingCredit": 5000,
  "taxCredit": 0
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "refunded"
}
```

- **Validation rules** — Require staff origin, CSRF, `refunds.transition`, a reason and Idempotency-Key. `approve` reserves explicit merchandise, shipping and tax components against the inspected units, frozen line totals, shipping charge and outstanding captured balance. `reject` releases a requested or approved refund. `process` records that the approved amount has been released for finance staff to process externally. Before `verify`, staff independently confirm the reference and exact amount in the provider merchant console. The submitted `sourceReference` must match the original collected payment, and credited components must match approval. The server prevents reuse of the same provider refund reference, serializes concurrent refunds and records the resulting payment status. Provider API automation, live acceptance and financial ledger posting remain separate. [SSLCOMMERZ refund status documentation](https://sslcommerz.com/integration-document/#query-the-refund-status).
- **Ledger credits** — Verified refunds post separate merchandise and shipping credits up to the corresponding revenue already recognized, net of earlier credits. Tax and unearned amounts remain collection adjustments. Refund verification does not restore stock or reverse COGS; those entries follow physical return inspection.

- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-187

**`POST /admin/reviews/{id}/actions`** — Advance reviews.

- **Auth / Role** — Staff session · reviews.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "approve",
  "revision": 1,
  "reason": "Manual review"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "approved"
}
```

- **Validation rules** — Require staff origin, CSRF, `reviews.transition`, Idempotency-Key and the current revision number from staff review detail. Approve or reject a pending review, or withdraw an approved review by rejecting it. A customer edit starts a new pending revision and invalidates stale moderation. Only approved revisions contribute to the published rating average.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-188

**`GET /me/returns`** — Read own returns.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Only records belonging to caller.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-189

**`GET /me/exchanges`** — Read own exchanges.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "dispatched",
      "shipment": { "tracking": "REPLACEMENT-123", "status": "dispatched" }
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require a signed-in customer and filter by ownership before pagination. Tracking is available after handover; `shipment` is null before dispatch.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-190

**`GET /me/refunds`** — Read own refunds.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Only records belonging to caller.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-191

**`GET /me/reviews`** — Read own reviews.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "stars": 5,
      "body": "Fits as measured",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require a customer session and filter by ownership before pagination. History includes pending and moderated revisions.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-192

**`GET /me/notifications`** — Read own notifications.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "message": "A parcel was dispatched for your SHAAJ order SH-123.",
      "read": false
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require a signed-in customer. List only the caller’s in-app notices. Order placement, cancellation, verified payment, carrier handover, RTO start, return decisions and inspection, replacement reservation or handover, and verified refunds enqueue events atomically. Email and SMS use the configured worker and are private delivery channels. Verified final order and replacement delivery through [API-183](#api-183) also enqueue notices.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-193

**`PATCH /admin/products/batch`** — Bulk edit products.

- **Auth / Role** — Staff session · products.update
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "ids": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "featured": true
}
```

**Success response (200)**

```json
{
  "changed": 1
}
```

- **Validation rules** — 1–100 distinct IDs. Reject the entire set on validation failure.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-194

**`PATCH /admin/pricing/batch`** — Bulk edit pricing.

- **Auth / Role** — Staff session · pricing.update
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "ids": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "regular": 100000
}
```

**Success response (200)**

```json
{
  "changed": 1
}
```

- **Validation rules** — 1–100 distinct IDs. Reject the entire set on validation failure.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-195

**`GET /admin/orders/{id}/invoice`** — Print invoice.

- **Auth / Role** — Staff session · orders.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "orderNumber": "SH-104",
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Cotton shirt",
      "sku": "SH-COTTON-M",
      "quantity": 1,
      "unitPrice": 100000
    }
  ],
  "address": {
    "locationId": "11db933b-f87d-4a12-b0b6-16febb171810",
    "recipient": "Asha",
    "street": "Road 4",
    "phone": "+8801700000000"
  },
  "subtotal": 100000,
  "discount": 0,
  "tax": 0,
  "fee": 5000,
  "total": 105000
}
```

- **Validation rules** — Require a staff session with `orders.read`. Checkout orders in `confirmed`, `packed`, `dispatched`, or `delivered` status are eligible. A missing or incomplete snapshot returns `404`.
- **Invoice data** — JSON for rendering and printing. The API uses the stored order address, SKU, product name, unit prices and totals in paisa. Historical lines can have a null name or SKU. Responses use `Cache-Control: no-store`.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-196

**`POST /auth/resend`** — Send a replacement link.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "email": "buyer@example.com"
}
```

**Success response (200)**

```json
{
  "message": "Request accepted"
}
```

- **Validation rules** — Return the same acknowledgement for unknown addresses, verified customers and requests inside the 60-second resend interval. When a replacement is issued for a pending customer, invalidate older proofs.
- **Browser requests** — Configured customer origin and JSON preflight.
- **Idempotent?** No, proofs are single use where applicable.

**Errors**

| Status | Code                | Message                        | When                                          |
| ------ | ------------------- | ------------------------------ | --------------------------------------------- |
| 400    | INVALID_INPUT       | Check request fields           | Malformed parameter or payload                |
| 403    | ACCESS_DENIED       | Access denied                  | Origin is not the configured customer origin  |
| 429    | RATE_LIMITED        | Retry later                    | Attempt budget exhausted                      |
| 503    | SERVICE_UNAVAILABLE | Account service is unavailable | The API needs a database and verification key |

### API-197

**`POST /admin/shipments/{id}/sync`** — Refresh tracking.

- **Auth / Role** — Staff session · shipping.sync
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "tracking": "TEST-104",
  "status": "dispatched",
  "providerStatus": "Pending"
}
```

- **Validation rules** — Implemented for configured Pathao sandbox and Steadfast merchant and REDX sandbox bookings with `shipping.sync`, staff origin, CSRF and Idempotency-Key. For Pathao, verify the stored consignment and merchant reference. For Steadfast, query by the saved merchant invoice, which must equal the local shipment UUID. For REDX, verify the tracking ID and merchant invoice against parcel details. Persist only bounded provider status evidence and observation time. Same-key replay returns its saved observation; a new key refreshes it. Renew an unauthorized cached token once for safe GET requests; create-order requests are never automatically retried. Current grants apply before the query and again before commit. `status` is the local fulfillment state and `providerStatus` is external evidence: a Delivered observation alone does not change order/parcel fulfillment, inventory valuation, earned revenue, COGS or COD collection. Record verified delivery through the staff proof action in [API-183](#api-183). Raw recipient details and authentication proofs are not returned.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                       | When                                               |
| ------ | ------------- | ----------------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields          | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied                 | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable            | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying       | Duplicate value, stale state or changed retry body |
| 503    | UNAVAILABLE   | Shipping provider unavailable | Gateway disabled or tracking could not be verified |

### API-198

**`GET /admin/notifications`** — List staff alerts.

- **Auth / Role** — Staff session · notifications.read
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "message": "Request accepted",
      "read": false
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "message": "Low stock: SH-NV-M"
}
```

- **Validation rules** — Only assigned alerts.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-199

**`GET /admin/settlements`** — List collections.

**Implemented backend** — Return online settlement records with `paymentId` and `settledAt`, ordered by timestamp descending then ID. Optional `from` and `to` are inclusive ISO timestamps with offsets and must be ordered. Require `payments.reconcile`; amounts outside the safe JSON integer range are decimal strings. COD statements have their own endpoints.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — None
- **Query parameters** — from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "reference": "PO-101",
      "gross": 105000,
      "fee": 2000,
      "net": 103000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Online settlements only; COD statements have separate reconciliation (start date must not exceed end date).
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-200

**`GET /sitemap`** — List localized public URLs.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "path": "/bn/products/navy-shirt"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Omit unpublished and private routes.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                           |
| ------ | ------------- | -------------------- | ------------------------------ |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload |

### API-201

**`POST /admin/refunds`** — Start paid cancellation refund.

- **Auth / Role** — Staff session · refunds.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "paymentId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reason": "Wrong size"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require an independently verified online payment flagged for a shopper/staff cancellation or rejected risk review, the frozen full amount and no active shipment or existing refund. Create the refund request, cancel the order and release its stock and coupon once in one transaction. Provider payout is separate and requires external evidence.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-202

**`POST /admin/returns`** — Record an assisted guest return.

- **Auth / Role** — Staff session · returns.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lineId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 1,
  "reason": "Wrong size",
  "contactEvidenceReference": "TICKET-163"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require staff origin, CSRF proof and `returns.create`. Staff verify the buyer using the phone saved on the guest order and supply the opaque reference for the completed contact check. The API requires a guest order with a recorded phone and applies normal window, exclusion and delivered-quantity rules. The claim holds its allocated units while awaiting review. Contact evidence and the staff audit are saved without copying the buyer phone or verification secret into the return record.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-203

**`GET /auth/csrf`** — Issue initial browser proof.

- **Auth / Role** — No · Public
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "csrfToken": "synthetic-token"
}
```

- **Validation rules** — Bind proof to the browser session and return no-store.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message       | When                                      |
| ------ | ------------- | ------------- | ----------------------------------------- |
| 403    | ACCESS_DENIED | Access denied | Untrusted origin or missing browser proof |
| 429    | RATE_LIMITED  | Retry later   | Attempt budget exhausted                  |

### API-204

**`GET /auth/me`** — Resolve current account and effective grants.

- **Auth / Role** — Session · Signed in
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "name": "Navy shirt",
  "permissions": ["products.read"]
}
```

- **Validation rules** — Read active grants for the authenticated identity.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message       | When                                  |
| ------ | ------------- | ------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied | Insufficient grant or ownership proof |

### API-205

**`GET /admin/supplier-payables`** — List supplier balances.

- **Auth / Role** — Staff session · supplier-payables.read
- **Path parameters** — None
- **Query parameters** — supplierId, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "liability": 100000,
      "paid": 60000,
      "credits": 0,
      "outstanding": 40000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Compute balances from posted receipt liabilities, payments and credits. Negative balances are supplier credits. Optional date filters are inclusive UTC dates and limit the ledger activity included.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-206

**`GET /admin/supplier-payables/entries`** — List payable and payment history.

- **Auth / Role** — Staff session · supplier-payables.read
- **Path parameters** — None
- **Query parameters** — supplierId, kind, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "kind": "payment",
      "amount": 60000,
      "reference": "BANK-104",
      "occurredAt": "2027-01-02T12:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Only permitted finance staff. Filter by supplier, entry kind or inclusive UTC dates. Payment entries include the recorded evidence reference and allocations.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-207

**`POST /admin/supplier-payables/invoices`** — Record supplier invoice.

- **Auth / Role** — Staff session · supplier-payables.invoice
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "INV-104",
  "receiptIds": ["11db933b-f87d-4a12-b0b6-16febb171810"],
  "total": 100000,
  "invoicedAt": "2027-01-02"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "verified"
}
```

- **Validation rules** — Require one to 100 distinct receipts with recorded liabilities for the supplier. The invoice total in paisa must equal their exact sum. Each receipt can match one invoice, and references are unique per supplier. Accept an integer number or a decimal digit string for totals beyond the JSON safe integer range. Accept the invoice date as YYYY-MM-DD. Matching only adds the invoice and its receipt links.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-208

**`POST /admin/supplier-payables/payments`** — Record verified supplier payment.

- **Auth / Role** — Staff session · supplier-payables.pay
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "BANK-104",
  "evidenceReference": "FINANCE-104",
  "amount": 60000,
  "occurredAt": "2027-01-02T12:00:00Z",
  "allocations": [
    {
      "receiptEntryId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "amount": 60000
    }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "outstanding": 40000
}
```

- **Validation rules** — Authorized finance staff record an already verified external payment and its evidence reference. The supplier payment reference must be unique. Distinct receipt allocations must add up to the full payment and cannot exceed remaining liabilities after prior payments and credits. Amounts are integer paisa. For values beyond the JSON safe integer range use decimal digit strings. The API records the payment and does not initiate a bank transfer.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-209

**`GET /admin/purchase-returns`** — Find supplier returns.

- **Auth / Role** — Staff session · purchase-returns.read
- **Path parameters** — None
- **Query parameters** — supplierId, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "reference": "PR-104",
      "status": "requested",
      "credit": 20000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Restrict by authorized supplier operation.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-210

**`GET /admin/purchase-returns/{id}`** — Inspect supplier return.

- **Auth / Role** — Staff session · purchase-returns.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "PR-104",
  "status": "requested",
  "lines": [
    {
      "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "condition": "damaged",
      "quantity": 2,
      "credit": 20000
    }
  ]
}
```

- **Validation rules** — Return original lot, condition and approved credit.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-211

**`POST /admin/purchase-returns`** — Request supplier return.

- **Auth / Role** — Staff session · purchase-returns.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reason": "Defective seam",
  "lines": [
    {
      "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "condition": "damaged",
      "quantity": 2
    }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "requested"
}
```

- **Validation rules** — Require an original receipt lot for the selected supplier and a free quantity in the named condition. Credit derives from the original receipt cost. Requesting a return does not reserve stock; approval rechecks and claims eligible units.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-212

**`POST /admin/purchase-returns/{id}/actions`** — Review or complete supplier return.

- **Auth / Role** — Staff session · purchase-returns.transition
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "approve",
  "reason": "Confirmed defect"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "approved"
}
```

- **Validation rules** — Approve or reject a requested return, or cancel a requested or approved return. Approval claims free lot units; cancellation releases the claim. To complete an approved return, use action complete with a reason and handoverReference identifying the verified handover record. Completion removes the claimed units and posts receipt-linked supplier credits once, even when the receipt was already paid.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-213

**`GET /admin/quality-control/inspections`** — List receipt inspections.

- **Auth / Role** — Staff session · quality-control.read
- **Path parameters** — None
- **Query parameters** — warehouseId, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 10,
      "accepted": 8,
      "rejected": 2,
      "status": "completed"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by permitted warehouse, inspection status and UTC dates. The response includes the lot quarantine balance and availableToInspect after pending inspections and approved supplier returns.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-214

**`GET /admin/quality-control/inspections/{id}`** — Read inspection details.

- **Auth / Role** — Staff session · quality-control.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 10,
  "accepted": 8,
  "rejected": 2,
  "reason": "Two defective seams",
  "status": "completed"
}
```

- **Validation rules** — Read inspection and remaining lot count.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-215

**`POST /admin/quality-control/inspections`** — Start inspection.

- **Auth / Role** — Staff session · quality-control.inspect
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "quantity": 10
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "pending"
}
```

- **Validation rules** — Claim uninspected quarantine under the stock and lot locks. Concurrent claims cannot spend the same quantity. Subtract existing inspection and approved supplier-return claims before admitting another claim.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-216

**`POST /admin/quality-control/inspections/{id}/complete`** — Record inspection result.

- **Auth / Role** — Staff session · quality-control.complete
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "accepted": 8,
  "rejected": 2,
  "reason": "Two defective seams"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "completed",
  "sellableAdded": 8,
  "damagedAdded": 2
}
```

- **Validation rules** — Accepted and rejected counts must total the claimed quantity. In one transaction release accepted units to sellable stock, move rejected units to the damaged lot balance and record the rejection source. A rejection leaves receipt liability and carrying cost in place.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-217

**`GET /admin/inventory/damaged-stock`** — List damaged stock.

- **Auth / Role** — Staff session · inventory.read
- **Path parameters** — None
- **Query parameters** — warehouseId, variantId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "sku": "SH-NV-M",
      "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 2,
      "unitCost": 10000
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1,
  "onHand": 5,
  "reserved": 1
}
```

- **Validation rules** — Filter current damaged lots by warehouse or variant. Each result includes the original receipt line and unit cost. Totals for on-hand and reserved cover stock balances with matching damaged lots.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-218

**`POST /admin/inventory/damaged-stock/actions`** — Record damaged stock or disposal.

- **Auth / Role** — Staff session · inventory.damage
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "lotId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "action": "dispose",
  "quantity": 2,
  "reason": "Unrecoverable seam defect"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "remainingDamaged": 0,
  "loss": 20000
}
```

- **Validation rules** — Require the inventory.damage supervisor grant. Damage transfers unreserved sellable units to the lot’s damaged balance without posting a loss. Disposal removes damaged units and posts the original receipt unit cost times quantity as one stock loss. Loss is returned as a decimal string if it exceeds the JSON safe integer range.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 409    | CONFLICT      | Refresh before retrying | Insufficient free stock               |

### API-219

**`GET /admin/abandoned-carts`** — List inactive baskets.

- **Auth / Role** — Staff session · cart.recovery.read
- **Path parameters** — None
- **Query parameters** — status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "cartId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "detected",
      "detectedAt": "2027-01-02T12:00:00Z",
      "activityAt": "2027-01-02T11:00:00Z",
      "reminderState": "not_queued",
      "remindedAt": null,
      "recoveredAt": null,
      "reminderEligible": false
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require `cart.recovery.read`. List persisted inactivity episodes, excluding carts currently converted. Filter status (`detected`, `resumed`, `merged`, `expired`, `recovered`) and inclusive ISO `from`/`to` detection timestamps, in descending detectedAt/ascending ID order. Return lifecycle and reminder timestamps/state only, without customer contact, guest ownership proof or recovery digest. One episode per cart activity timestamp. Edits close detected episodes as resumed, merge closes the source as merged and target as resumed, and checkout closes detected episodes as converted in the same transaction. The optional worker expires guest episodes in bounded batches. `reminderEligible` reflects current eligibility when read. API-220 checks eligibility again before writing.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-220

**`POST /admin/abandoned-carts/{id}/remind`** — Queue a recovery reminder.

- **Auth / Role** — Staff session · cart.recovery.send
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "message": "Reminder queued"
}
```

- **Validation rules** — Require staff CSRF proof. Queue after at least 24 hours of inactivity for an open, nonempty customer cart with verified email, enabled email preference and current-policy opt-in. Limit to one reminder per episode and one per customer in seven days. Recheck recipient, consent, inactivity and cart state before sending. A queued reminder expires after 24 hours. The link token expires 24 hours after issue, and the database stores its digest. Worker email delivery is opt-in and depends on deployed redemption and storefront integration.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-221

**`POST /cart/recover`** — Restore a recoverable cart.

- **Auth / Role** — Session or guest proof · Shopper
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "token": "example-single-use-proof"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "lines": [
    {
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "quantity": 1,
      "price": 100000,
      "available": true
    }
  ],
  "subtotal": 100000
}
```

- **Validation rules** — Require customer-origin CSRF proof and the owner's authenticated account or valid guest cookie. Consume an unexpired token once to resume the same open, unchanged cart. Reprice from current catalog and stock data, retain unavailable lines with `available: false`, and use `price: null` when the item is no longer purchasable. The subtotal includes lines that still have a price. No stock is reserved. Exact retries return the saved snapshot; subsequent cart reads use current data.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-222

**`GET /admin/risk-rules`** — List risk rule versions.

- **Auth / Role** — Staff session · fraud-prevention.rules.read
- **Path parameters** — None
- **Query parameters** — q, active, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Repeated COD returns",
      "version": 1,
      "conditions": {
        "maxFailedDeliveries": 2,
        "windowDays": 90
      },
      "active": false
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Include disabled and previous versions. Search by name, filter active with `true` or `false`, and use stable name/version pagination. Require `fraud-prevention.rules.read`.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-223

**`POST /admin/risk-rules`** — Create a rule version.

- **Auth / Role** — Staff session · fraud-prevention.rules.update
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Repeated COD returns",
  "conditions": {
    "maxFailedDeliveries": 2,
    "windowDays": 90
  },
  "active": false
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "version": 1
}
```

- **Validation rules** — Require the configured staff origin, CSRF, `Idempotency-Key` and `fraud-prevention.rules.update`. Create the next immutable version for the trimmed, case-sensitive name; default `active` is false. Activating a version retires the previously active version of that name atomically. Threshold fields combine as OR: `maxFailedDeliveries` (1–100) is reached at that many distinct prior COD orders with a persisted final `rto` event in the inclusive window, `windowDays` (1–365, default 90); `maxTotalPaisa` is exceeded above a positive paisa amount; `maxUnits` (1–1000) is exceeded above that unit count. Optional `paymentMethod` limits the whole rule to `cod`, `bkash` or `sslcommerz`. At least one threshold is required. No protected traits or arbitrary expressions are accepted. COD history uses only the current verified customer account, never phone-number matching. Guests requiring repeat-history evidence remain pending manual review. Payment failures, expiry and transient delivery retries do not count as final COD returns.
- **Assessment** — Placement stores the evaluated rule IDs, versions, conditions, signal counts and hits in the same transaction as the order and stock hold. Any hit flags the order. No active rules, invalid persisted conditions or insufficient account history leave risk pending; otherwise it is cleared. Old assessment evidence never changes when rules are edited or activated. High-risk provider evidence can still flag the order independently. Carrier workflows will produce verified final RTO events in their delivery tasks. Existing orders keep their previous risk state and enter the manual review workflow in T-080. Production thresholds are explicit operator configuration, with no automatically enabled rule.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-224

**`PATCH /admin/risk-rules/{id}`** — Activate or retire a rule.

- **Auth / Role** — Staff session · fraud-prevention.rules.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "active": true
}
```

- **Validation rules** — Accept only `active`; conditions and name changes require a new version. Record activation in audit, retain prior conditions and order assessments, and serialize against placement assessment. Same-key replay returns the stored result; a changed body returns 409. Current permission and session checks apply to replay too.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-225

**`GET /admin/risk-reviews`** — List orders awaiting risk review.

- **Auth / Role** — Staff session · fraud-prevention.review
- **Path parameters** — None
- **Query parameters** — status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "status": "flagged",
      "orderStatus": "confirmed",
      "assessmentStatus": "flagged",
      "hits": {
        "assessedAt": "2026-12-21T06:00:00Z",
        "rules": [
          {
            "ruleId": "11db933b-f87d-4a12-b0b6-16febb171810",
            "version": 1,
            "hits": ["repeated_cod_return"]
          }
        ]
      },
      "reason": "Configured operational threshold reached",
      "decisions": []
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Require `fraud-prevention.review`. Default to active orders with pending or flagged risk; optional status filters include historical approved, rejected and cleared assessments. `from` and `to` are inclusive ISO timestamps with offsets and must be ordered. Page by initial assessment creation time and ID. Show current order risk separately from immutable assessment evidence and appended decision history. Restrict operational signals and reviewer identifiers to this staff surface; omit shopper contact and authentication data.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-226

**`GET /admin/risk-reviews/{id}`** — Read a risk assessment.

- **Auth / Role** — Staff session · fraud-prevention.review
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "flagged",
  "orderStatus": "confirmed",
  "assessmentStatus": "flagged",
  "hits": {
    "assessedAt": "2026-12-21T06:00:00Z",
    "rules": [
      {
        "ruleId": "11db933b-f87d-4a12-b0b6-16febb171810",
        "version": 1,
        "hits": ["repeated_cod_return"]
      }
    ]
  },
  "reason": "Configured operational threshold reached",
  "decisions": []
}
```

- **Validation rules** — Require `fraud-prevention.review`. Read an initial assessment ID, its stored rule and signal evidence, current order risk and appended manual decisions (decision ID, status, reason, reviewer and reviewedAt). Legacy active orders receive one assessment via additive backfill; existing flags are preserved. No rule re-evaluation or contact data is included.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-227

**`POST /admin/risk-reviews/{id}/actions`** — Approve or reject a flagged order.

- **Auth / Role** — Staff session · fraud-prevention.decide
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "approve",
  "reason": "Customer verified"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "approved",
  "dispatchAllowed": true
}
```

- **Validation rules** — Require staff origin, CSRF, `fraud-prevention.decide`, Idempotency-Key and a nonempty reason. Serialize with packing on the order row and recheck the current session/grant even on replay. Decide only pending or flagged risk on an awaiting-payment, confirmed or packed order without active carrier booking or cost issues. Append immutable reviewer, reason and decision evidence; preserve the initial assessment. Approval sets risk approved and computes `dispatchAllowed` from payment and hold prerequisites. Rejection of COD or an unverified unpaid online order cancels once, releases holds and coupon usage, and voids pending collection attempts in the same transaction. Rejection of a verified paid order sets rejected risk, routes an otherwise unflagged payment to `risk_rejection_refund_review`, and returns `cancellationStatus=refund_review_pending`; preserve verified evidence and the hold until finance-approved cancellation/refund in T-127. Existing payment review reasons remain intact. It does not issue a refund or claim completed paid cancellation. Same-key replay returns the stored outcome; a changed reason/action returns 409. UI and finance-approved paid cancellation remain separate.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-228

**`GET /admin/cod-settlements`** — List courier settlement statements.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — None
- **Query parameters** — carrier, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "carrier": "Pathao",
      "reference": "COD-104",
      "statementDate": "2027-01-02",
      "gross": 100000,
      "fee": 5000,
      "net": 95000,
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Requires `payments.reconcile`. Filter by carrier, status (`pending`, `partial` or `reconciled`) and inclusive statement dates (`YYYY-MM-DD`). Results are ordered by date descending and ID ascending. The list and detail report `lastReconciledAt`, `nextReconcileAt` and `scheduledAttempts` alongside statement history. Closed or exhausted statements have a null next scheduled attempt.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-229

**`GET /admin/cod-settlements/{id}`** — Inspect courier statement matching.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "reference": "COD-104",
  "status": "pending",
  "lines": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "tracking": "TEST-104",
      "gross": 50000,
      "fee": 2500,
      "net": 47500,
      "status": "unmatched"
    }
  ]
}
```

- **Validation rules** — Requires `payments.reconcile`. Return the statement header and lines sorted by tracking. New lines are unmatched with empty shipment and payment IDs. Unresolved lines expose a machine-readable `matchReason` after matching has been attempted.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-230

**`POST /admin/cod-settlements`** — Record courier statement.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "carrier": "Pathao",
  "reference": "COD-104",
  "statementDate": "2027-01-02",
  "gross": 50000,
  "fee": 2500,
  "net": 47500,
  "lines": [
    {
      "tracking": "TEST-104",
      "gross": 50000,
      "fee": 2500,
      "net": 47500
    }
  ]
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "pending"
}
```

- **Validation rules** — Require `payments.reconcile`, the staff origin, CSRF proof and an `Idempotency-Key`. Supported carriers are Manual, Pathao, Steadfast and REDX. Supply a calendar date and one to 500 lines. Header and line amounts are nonnegative integer paisa, each gross equals fee plus net, and each header amount equals the sum of its lines. Large amounts use decimal strings. A carrier/reference pair is unique across statements and tracking is unique within each batch. Saving records the header, unmatched lines, staff audit and retry result atomically. Payment collection and financial posting are unchanged during statement intake.
- **Idempotent?** Yes. Same-actor, same-key retries return the original result for 24 hours, including reordered lines. A changed body or an existing carrier/reference with another key returns 409.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 409    | CONFLICT      | Refresh before retrying | Amount or reference mismatch          |

### API-231

**`POST /admin/cod-settlements/{id}/reconcile`** — Match courier statement.

- **Auth / Role** — Staff session · payments.reconcile
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "reconciled",
  "matched": 1,
  "unmatched": 0
}
```

- **Validation rules** — Require `payments.reconcile`, the staff origin, CSRF and an `Idempotency-Key`. Match exact carrier and tracking for a verified delivered original shipment on a delivered COD order. A single BDT COD payment must agree with the line gross and frozen order total. Eligible pending collections become paid atomically. An already collected payment keeps its original collection timestamp. Delivery and existing collection evidence must fall on or before the statement date in Asia/Dhaka. Future statement dates cannot reconcile. One payment can link to one statement line. Unresolved lines keep a `matchReason` and are eligible for a later retry. The response returns cumulative batch counts. If enabled, scheduled reconciliation applies the same matching rules to up to four due batches per poll, with 15 minutes between attempts and up to 12 scheduled attempts per batch. An exhausted batch can still be reconciled manually. Each matched line with a positive fee posts a separate settlement fee debit dated by the courier statement day in Asia/Dhaka. Unmatched lines post no fee, and matching leaves earned revenue and COGS unchanged.
- **Idempotent?** Yes. A retry with the same key returns the saved batch outcome for 24 hours. After correcting evidence, submit a fresh key to retry unmatched lines.

**Errors**

| Status | Code          | Message                 | When                                  |
| ------ | ------------- | ----------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record        |
| 409    | CONFLICT      | Refresh before retrying | The statement date is in the future   |

### API-232

**`GET /me/support/tickets`** — List own support tickets.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "subject": "Exchange delivery",
      "status": "open"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Owner only.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-233

**`POST /me/support/tickets`** — Open support ticket.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "subject": "Exchange delivery",
  "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "body": "When will my replacement arrive?"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "open"
}
```

- **Validation rules** — Require a customer account and CSRF proof. Subject and body are trimmed and limited to 160 and 4,000 characters respectively. An optional order must belong to the caller. The ticket and its opening message are saved together. The retry key is scoped to the customer.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-234

**`GET /me/support/tickets/{id}`** — Read ticket conversation.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "subject": "Exchange delivery",
  "status": "open",
  "messages": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "body": "When will my replacement arrive?",
      "author": "customer"
    }
  ]
}
```

- **Validation rules** — Owner only, chronological messages.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-235

**`POST /me/support/tickets/{id}/messages`** — Reply to own ticket.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "body": "Thank you"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Owner only, reject closed ticket unless reopened by staff.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-236

**`GET /admin/support/tickets`** — List staff ticket queue.

- **Auth / Role** — Staff session · support.read
- **Path parameters** — None
- **Query parameters** — status, assigneeId, q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "subject": "Exchange delivery",
      "status": "open",
      "assigneeId": "11db933b-f87d-4a12-b0b6-16febb171810"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Return unassigned tickets and tickets assigned to the signed-in agent. Filters apply inside that scope.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-237

**`GET /admin/support/tickets/{id}`** — Read authorized conversation.

- **Auth / Role** — Staff session · support.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "subject": "Exchange delivery",
  "status": "open",
  "messages": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "body": "When will my replacement arrive?",
      "author": "customer"
    }
  ]
}
```

- **Validation rules** — Return the conversation only when the ticket is unassigned or assigned to the signed-in agent.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-238

**`POST /admin/support/tickets/{id}/messages`** — Reply as staff.

- **Auth / Role** — Staff session · support.reply
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "body": "We are checking your shipment."
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Require CSRF and a ticket that is unassigned or assigned to the signed-in agent. Reject replies to closed tickets. Trim and validate the plain-text message, record a staff audit entry and add a generic inbox notice for active customers who enabled in-app notifications. The notice contains no conversation content.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-239

**`PATCH /admin/support/tickets/{id}`** — Assign or change ticket state.

- **Auth / Role** — Staff session · support.assign
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "assigneeId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "resolved"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "resolved"
}
```

- **Validation rules** — Require CSRF and `support.assign` for the endpoint, with the additional `support.status` grant for a status field. An assignee must be active staff with `support.read`; use a null assignee to unassign. Open tickets can move to in progress or resolved. In-progress tickets can return to open or move to resolved. Resolved tickets can return to in progress or close. Reopen a closed ticket to open before or with reassignment. Status changes add a generic private inbox notice for active customers with in-app notifications enabled.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-240

**`GET /me/privacy`** — Read current privacy preferences.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "policyVersion": "2027-01",
  "purposes": [
    {
      "purpose": "cart_recovery",
      "granted": false
    }
  ]
}
```

- **Validation rules** — Show effective consent by purpose for the published privacy policy version. Optional purposes default to false for each new version.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message                             | When                                  |
| ------ | ------------- | ----------------------------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied                       | Insufficient grant or ownership proof |
| 503    | UNAVAILABLE   | Privacy preferences are unavailable | No versioned policy is published      |

### API-241

**`PUT /me/privacy/consents/{purpose}`** — Record consent preference.

- **Auth / Role** — Session · Customer
- **Path parameters** — purpose
- **Query parameters** — None

**Request body**

```json
{
  "granted": true,
  "policyVersion": "2027-01"
}
```

**Success response (200)**

```json
{
  "purpose": "cart_recovery",
  "granted": true
}
```

- **Validation rules** — Require current policy version and recognized optional purpose. Append a decision only when the effective preference changes. Require the customer browser origin and CSRF proof.
- **Idempotent?** Yes, same target state.

**Errors**

| Status | Code          | Message                             | When                                               |
| ------ | ------------- | ----------------------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields                | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied                       | Insufficient grant or ownership proof              |
| 503    | UNAVAILABLE   | Privacy preferences are unavailable | No versioned policy is published                   |
| 409    | CONFLICT      | Refresh before retrying             | Duplicate value, stale state or changed retry body |

### API-242

**`GET /me/privacy/data-requests`** — List own personal data requests.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — status, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "kind": "access",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Owner only.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-243

**`POST /me/privacy/data-requests`** — Request data access or deletion.

- **Auth / Role** — Session · Customer
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "kind": "access"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "pending"
}
```

- **Validation rules** — Require verified email and a password-authenticated customer session started within the previous 10 minutes. Refreshing a session does not restart this window. POST requires customer origin and CSRF proof. One pending or processing request per customer and kind. Deletion requests use the same intake and staff review flow.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-244

**`GET /me/privacy/data-requests/{id}/download`** — Download prepared personal data.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "url": "/api/v1/me/privacy/data-requests/11db933b-f87d-4a12-b0b6-16febb171810/export?proof=SIGNED_PROOF",
  "expiresAt": "2027-01-02T12:05:00Z"
}
```

- **Validation rules** — Require a fresh customer login and a completed own access request. The response URL is relative to the API origin. Request that URL with the same customer session to receive a private JSON attachment. The proof expires after at most five minutes and cannot outlive the fresh-login window. Both responses use `Cache-Control: no-store`. An invalid, expired or mismatched proof returns 404. A new password login can obtain a new link.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

#### Scoped JSON attachment

`GET /me/privacy/data-requests/{id}/export?proof=...` requires the same customer session, a fresh login, and a proof issued for this request. The attachment contains `version`, `generatedAt` and `data`. The data reflects the records at download time. Paisa amounts are decimal strings.

The version 1 projection includes profile and account metadata, address-book locations and streets, owned order items and totals, customer-authored messages for owned tickets, and consent history. It excludes address recipients and their phone numbers, frozen delivery contacts, staff-authored text, credentials, provider references and internal risk and audit data. Refer requests for additional records containing other people's information to individual reviewer assessment. [ICO guidance on mixed personal data](https://ico.org.uk/for-organisations/advice-for-small-organisations/subject-access-requests-sar/subject-access-request-advice)

### API-245

**`GET /admin/consent-records`** — Review consent records.

- **Auth / Role** — Staff session · privacy.read
- **Path parameters** — None
- **Query parameters** — customerId, purpose, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "customerId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "purpose": "cart_recovery",
      "policyVersion": "2027-01",
      "granted": false
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Restrict contact access and return immutable history.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-246

**`GET /admin/privacy-requests`** — List personal data requests.

- **Auth / Role** — Staff session · privacy.review
- **Path parameters** — None
- **Query parameters** — kind, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "customerId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "kind": "deletion",
      "status": "pending"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Only privacy reviewers. Supply ISO 8601 UTC timestamps for optional inclusive `from` and `to` filters.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-247

**`GET /admin/privacy-requests/{id}`** — Review request details.

- **Auth / Role** — Staff session · privacy.review
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "kind": "deletion",
  "status": "pending",
  "reason": "Awaiting verification"
}
```

- **Validation rules** — Returns request state, review reason, reviewer identifier and fulfillment timestamps. Customer records and export contents are outside this response.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-248

**`POST /admin/privacy-requests/{id}/actions`** — Resolve a verified request.

- **Auth / Role** — Staff session · privacy.resolve
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "approve",
  "reason": "Identity verified"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "completed"
}
```

- **Validation rules** — Resolve a pending access request after verifying identity. Require a staff origin, CSRF proof and a reason. Approval permits on-demand generation of the scoped export and returns `completed`. Rejection returns `rejected`.

For deletion approval, the reviewer must set `retentionReviewed: true` after checking disputes, investigations and preservation holds. A missing attestation or an open fulfillment, return, refund, support or outbound-send obligation returns 409 and leaves the request pending. Approval atomically disables sign-in, revokes active sessions and proofs, redacts eligible account contacts and closed support text, expires unused quote addresses and clears recovery links. Order and issued quote snapshots, payment, settlement, tax, inventory, ledger, and consent evidence are preserved under the retention policy. Deletion approval returns `completed`.

- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-249

**`GET /admin/backup-runs`** — List backup and restore verification results.

- **Auth / Role** — Staff session · backup.read
- **Path parameters** — None
- **Query parameters** — kind, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "kind": "backup",
      "status": "verified",
      "completedAt": "2027-01-02T12:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Return run ID, kind, status and completion time. Filter by start time. Date-only filters use Asia/Dhaka day boundaries. Backup execution, artifact access and restore operations remain separate.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 503    | UNAVAILABLE   | Service unavailable  | Probe failed                          |

### API-250

**`GET /admin/finance/overview`** — Review operational finance totals.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — from, to

**Request body** — None.

**Success response (200)**

```json
{
  "netRevenue": 100000,
  "cogs": 60000,
  "grossProfit": 40000,
  "expenses": 20000,
  "fees": 5000,
  "stockLoss": 0,
  "operatingProfit": 15000
}
```

- **Validation rules** — Use posted events only, Asia/Dhaka date range, tax excluded; receipts and supplier payments are not revenue or operating expense; use signed sums by event kind; gross and operating profit may be negative.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-251

**`GET /admin/finance/cogs`** — Read cost of goods sold.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — from, to

**Request body** — None.

**Success response (200)**

```json
{
  "cogs": 60000,
  "rows": [
    {
      "sku": "SH-NV-M",
      "deliveredUnits": 2,
      "returnedSellableUnits": 0,
      "netCogs": 60000
    }
  ]
}
```

- **Validation rules** — Use original shipment cost issues and recognized recovery events. Include only sellable returns in the returned-unit count. Legacy order lines without a frozen SKU use a null SKU group. Use [API-269](#api-269) to trace the underlying postings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-252

**`GET /admin/finance/inventory-valuation`** — Read inventory cost by condition.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "sellable": 60000,
  "quarantine": 30000,
  "damaged": 10000,
  "inTransit": 30000,
  "total": 130000,
  "asOf": "2027-01-02T12:00:00Z",
  "warehouses": [
    {
      "warehouseId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "sellable": 60000,
      "quarantine": 30000,
      "damaged": 10000,
      "inTransit": 30000,
      "total": 130000
    }
  ]
}
```

- **Validation rules** — Sum remaining lot costs and outstanding dispatched issues. Internal cost valuation before any accounting write-down. In-transit amounts are attributed to the originating warehouse. Amounts must fit the JSON safe integer range. The result is a single database snapshot; delivery, return and loss transitions depend on their respective workflows.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message       | When                                  |
| ------ | ------------- | ------------- | ------------------------------------- |
| 403    | ACCESS_DENIED | Access denied | Insufficient grant or ownership proof |

### API-253

**`GET /admin/finance/profit-loss`** — Read operating profit and loss.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — from, to

**Request body** — None.

**Success response (200)**

```json
{
  "netRevenue": 100000,
  "cogs": 60000,
  "grossProfit": 40000,
  "expenses": 20000,
  "fees": 5000,
  "stockLoss": 0,
  "operatingProfit": 15000
}
```

- **Validation rules** — Summarize immutable postings in the inclusive Asia/Dhaka period. Apply debits and credits by event kind. Gross and operating profit may be negative. Amounts beyond the safe JSON integer range are decimal strings. Use [API-269](#api-269) to trace the underlying postings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-254

**`GET /admin/finance/events`** — Trace posted financial events.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — kind, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "kind": "cogs",
      "direction": "debit",
      "amount": 60000,
      "orderId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "recognizedAt": "2027-01-02T12:00:00Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Read immutable source-linked records only.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-255

**`GET /admin/expense-categories`** — List expense classifications.

- **Auth / Role** — Staff session · expenses.read
- **Path parameters** — None
- **Query parameters** — q, active, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Packaging",
      "active": true
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by active or archived status, name and pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-256

**`POST /admin/expense-categories`** — Create expense category.

- **Auth / Role** — Staff session · expenses.category
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "name": "Packaging"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Category names are unique after Unicode normalization, whitespace normalization and lowercase conversion. New categories are active.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-257

**`PATCH /admin/expense-categories/{id}`** — Edit expense classification.

- **Auth / Role** — Staff session · expenses.category
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "name": "Packaging",
  "active": true
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810"
}
```

- **Validation rules** — Set `active: false` to archive a category while preserving expense history. The name and active state can be edited independently.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-258

**`GET /admin/expenses`** — List expense records.

- **Auth / Role** — Staff session · expenses.read
- **Path parameters** — None
- **Query parameters** — categoryId, status, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "categoryId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "amount": 20000,
      "status": "posted",
      "incurredAt": "2027-01-02"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Filter by category, status and inclusive incurred dates (`YYYY-MM-DD`). The amount is an integer number of paisa or a decimal string above the safe JSON integer range.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-259

**`GET /admin/expenses/{id}`** — Read expense detail.

- **Auth / Role** — Staff session · expenses.read
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "categoryId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "amount": 20000,
  "description": "Packaging supplies",
  "reference": "EX-104",
  "status": "posted",
  "incurredAt": "2027-01-02"
}
```

- **Validation rules** — Includes the original expense and replacement links where applicable.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |
| 404    | NOT_FOUND     | Record unavailable   | Missing or inaccessible record        |

### API-260

**`POST /admin/expenses`** — Record draft expense.

- **Auth / Role** — Staff session · expenses.create
- **Path parameters** — None
- **Query parameters** — None

**Request body**

```json
{
  "categoryId": "11db933b-f87d-4a12-b0b6-16febb171810",
  "amount": 20000,
  "description": "Packaging supplies",
  "reference": "EX-104",
  "incurredAt": "2027-01-02"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "draft"
}
```

- **Validation rules** — Require a positive amount in paisa and an active category. Use this endpoint for operating costs. Inventory purchases, supplier settlements and carrier fees have their own records. Optional `reversesId` must identify a reversed expense and creates a unique `correctedFromId` link. Draft creation writes audit and retry evidence without posting a ledger event.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-261

**`PATCH /admin/expenses/{id}`** — Edit draft expense.

- **Auth / Role** — Staff session · expenses.update
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "amount": 21000,
  "description": "Packaging supplies"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "draft"
}
```

- **Validation rules** — Only drafts may be edited. At least one editable field is required. Changing category requires an active destination category. Other fields of an existing draft with an archived category can still be edited. Posting follows API-262.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-262

**`POST /admin/expenses/{id}/actions`** — Post or correct expense.

- **Auth / Role** — Staff session · expenses.post
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "action": "post",
  "reason": "Receipt verified"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "posted"
}
```

- **Validation rules** — Accepts `post` or `reverse` and a trimmed reason of 1–500 characters. Requires staff CSRF proof. Posting a draft records an expense debit at posting time. Reversing a posted expense requires its original ledger debit and records an equal credit at reversal time. The original ledger event and posting timestamp are preserved. Both actions record the staff actor and supplied reason in the audit log. A replacement can be created as a separate draft via API-260 with `reversesId` identifying the reversed expense.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-263

**`POST /admin/quality-control/inspections/{id}/cancel`** — Cancel incomplete inspection.

- **Auth / Role** — Staff session · quality-control.inspect
- **Path parameters** — id
- **Query parameters** — None

**Request body**

```json
{
  "reason": "Count must be repeated"
}
```

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "cancelled"
}
```

- **Validation rules** — Pending inspection only; release its quarantine claim without moving units.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                               |
| ------ | ------------- | ----------------------- | -------------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed parameter or payload                     |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or ownership proof              |
| 404    | NOT_FOUND     | Record unavailable      | Missing or inaccessible record                     |
| 409    | CONFLICT      | Refresh before retrying | Duplicate value, stale state or changed retry body |

### API-264

**`GET /admin/supplier-payables/invoices`** — List matched supplier invoices.

- **Auth / Role** — Staff session · supplier-payables.read
- **Path parameters** — None
- **Query parameters** — supplierId, from, to, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "supplierId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "reference": "INV-104",
      "total": 100000,
      "status": "verified"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — List matched invoices with their receipt IDs and associated amounts. Filter inclusively by invoice date. Amounts beyond the JSON safe integer range are returned as decimal strings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-265

**`GET /admin/finance/expense-report`** — Summarize costs by expense category.

- **Auth / Role** — Staff session · finance.read
- **Path parameters** — None
- **Query parameters** — from, to

**Request body** — None.

**Success response (200)**

```json
{
  "total": 20000,
  "categories": [
    {
      "categoryId": "11db933b-f87d-4a12-b0b6-16febb171810",
      "name": "Packaging",
      "netPosted": 20000
    }
  ]
}
```

- **Validation rules** — Include only linked expense debits and reversal credits in the inclusive Asia/Dhaka period. Each event falls in its own recognition period. Keep historical postings for archived categories and use the current category name. A reversal-only period can have negative totals. Amounts beyond the safe JSON integer range are decimal strings.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                                  |
| ------ | ------------- | -------------------- | ------------------------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter or payload        |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant or ownership proof |

### API-266

**`GET /admin/suppliers/{id}/purchases`** — List supplier purchase history.

- **Auth / Role** — Staff session · suppliers.read and purchases.read
- **Path parameters** — id
- **Query parameters** — q, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "reference": "PO-101",
      "status": "confirmed",
      "createdAt": "2026-12-19T09:00:00.000Z"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Scope to the selected supplier before pagination, including inactive suppliers. Filter by reference and order by creation time, newest first.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                    |
| ------ | ------------- | -------------------- | ----------------------- |
| 400    | INVALID_INPUT | Check request fields | Malformed parameter     |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant      |
| 404    | NOT_FOUND     | Record unavailable   | Supplier does not exist |

### API-267

**`POST /admin/purchases/{id}/confirm`** — Confirm a purchase draft.

- **Auth / Role** — Staff session · purchases.confirm
- **Path parameters** — id
- **Query parameters** — None

**Request body** — None or an empty JSON object.

**Success response (200)**

```json
{
  "id": "11db933b-f87d-4a12-b0b6-16febb171810",
  "status": "confirmed"
}
```

- **Validation rules** — Require a draft with at least one cost line. A confirmed purchase can no longer be edited through the draft endpoint. Confirmation records the commitment and leaves stock and liability to receiving.
- **Idempotent?** Yes, supply Idempotency-Key.

**Errors**

| Status | Code          | Message                 | When                                          |
| ------ | ------------- | ----------------------- | --------------------------------------------- |
| 400    | INVALID_INPUT | Check request fields    | Malformed reference or confirmation body      |
| 403    | ACCESS_DENIED | Access denied           | Insufficient grant or missing CSRF proof      |
| 404    | NOT_FOUND     | Record unavailable      | Purchase does not exist                       |
| 409    | CONFLICT      | Refresh before retrying | Purchase has no lines or is no longer a draft |

### API-268

**`GET /admin/inventory/alerts`** — List current sellable stock threshold alerts.

- **Auth / Role** — Staff session · inventory.read
- **Path parameters** — None
- **Query parameters** — q, warehouseId, variantId, page, limit

**Request body** — None.

**Success response (200)**

```json
{
  "items": [
    {
      "id": "11db933b-f87d-4a12-b0b6-16febb171810",
      "warehouseId": "9958bcc2-081c-44b4-bf10-812aebd0e658",
      "variantId": "11db933b-f87d-4a12-b0b6-16febb171812",
      "warehouseCode": "DHA",
      "sku": "SH-NV-M",
      "onHand": 5,
      "reserved": 5,
      "threshold": 2,
      "available": 0,
      "severity": "out_of_stock"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

- **Validation rules** — Include active warehouses and SKUs with an existing balance at or below their threshold. Zero available units produce `out_of_stock`; positive quantities at or below the threshold produce `low_stock`. Filter by warehouse, variant or SKU before pagination.
- **Idempotent?** Yes, read only.

**Errors**

| Status | Code          | Message              | When                         |
| ------ | ------------- | -------------------- | ---------------------------- |
| 400    | INVALID_INPUT | Check request fields | Invalid filter or pagination |
| 403    | ACCESS_DENIED | Access denied        | Insufficient grant           |

## 5. Payment Endpoints Note

COD creates an unpaid collection record at order placement. Online initialization creates a provider session for the stored amount. Accept only enabled providers. Callback examples show normalized fields after provider-specific decoding. Confirm native payload and signature rules in sandbox before enabling an adapter. Re-query transaction status server-side and compare merchant, order reference, BDT and gross amount. Provider callbacks in this design represent successful or status-bearing notifications. Failed checks cannot credit an order. Record the provider event and payment transition atomically. A replay returns the original acknowledgement. Late funds after expiry enter review and never resurrect released stock.

Redirect to /{locale}/payment/success or /{locale}/payment/failed. Cancellation returns to checkout. Always fetch verified status before showing success. Map the verified callback result to the provider acknowledgement format.

## 6. Common Error Format

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "Refresh before retrying",
    "details": [{ "field": "quoteId", "reason": "Expired" }]
  }
}
```

Common errors include 401 for expired credentials, 403 for denied access, 429 for throttling and 503 for dependency outages. Return a request ID without stack traces.

## 7. Rate Limits & Security Headers

Proposed per-minute limits are 5 sign-in or recovery attempts per account and IP, 20 checkout mutations per shopper and 120 reads per IP. Return Retry-After when limited. Isolate provider traffic. Apply Helmet, strict allowed origins, TLS, no-store on private data and content type protection. Generate artifacts with `pnpm --filter @shaaj/api docs:generate`; check for drift with `pnpm --filter @shaaj/api docs:check`. Swagger UI reads the checked-in OpenAPI export, and openapi-to-postmanv2 generates its Postman collection. See the [API artifact workflow](../apps/api/docs/README.md) and [Express middleware reference](https://expressjs.com/en/guide/using-middleware/).

### API-270

**`GET /admin/reports/sales`** — Read sales results.

- **Auth / Role** — Staff session · analytics.read
- **Query parameters** — from, to. Both dates are inclusive in Asia/Dhaka.
- **Validation rules** — Count verified BDT receipts and deduct confirmed provider-backed refunds on completion day. Return daily net receipt totals.
- **Idempotent?** Yes, read only.

### API-271

**`GET /admin/reports/conversion`** — Read visit conversion.

- **Auth / Role** — Staff session · analytics.read
- **Query parameters** — from, to. Both dates are inclusive in Asia/Dhaka.
- **Validation rules** — Count visits and linked successfully placed orders. Return converted visit count, conversion rate and daily series.
- **Idempotent?** Yes, read only.

### API-272

**`GET /admin/reports/products`** — Read top-selling products.

- **Auth / Role** — Staff session · analytics.read
- **Query parameters** — from, to. Both dates are inclusive in Asia/Dhaka.
- **Validation rules** — Rank up to 10 products by ordered units across eligible confirmed, packed, dispatched or delivered orders.
- **Idempotent?** Yes, read only.

### API-273

**`GET /admin/reports/customers`** — Read customer activity.

- **Auth / Role** — Staff session · analytics.read
- **Query parameters** — from, to. Both dates are inclusive in Asia/Dhaka.
- **Validation rules** — Return registered-customer distinct buyers, repeat-order counts and daily activity for eligible orders. Guest orders are excluded.
- **Idempotent?** Yes, read only.

### API-274

**`GET /me/privacy/data-requests/{id}/export`** — Export scoped personal data.

- **Auth / Role** — Session · Customer
- **Path parameters** — id
- **Query parameters** — proof
- **Validation rules** — Require the same customer session and a fresh login, plus a proof issued for this request. Return a private JSON attachment as versioned personal data. Invalid, expired or mismatched proofs return 404.
- **Idempotent?** Yes, read only.

### API-269

**`GET /admin/finance/postings`** — List underlying financial postings.

- **Auth / Role** — Staff session · finance.read
- **Query parameters** — from, to, page, limit. Dates are inclusive in Asia/Dhaka. Page defaults to 1, limit defaults to 20 and accepts up to 100.
- **Success response (200)** — `{ items, page, limit, hasMore }`. Each item contains `id`, `eventKey`, `kind`, `direction`, `amount` and `recognizedAt`. Amounts beyond the safe JSON integer range are decimal strings.
- **Source references** — The event key identifies the originating entity and action. For example, `cost-issue:{id}:cogs` references the FIFO cost issue and `expense:{id}:reverse` references the reversed expense.
- **Errors** — 400 for invalid dates or pagination, 403 for insufficient permission.
