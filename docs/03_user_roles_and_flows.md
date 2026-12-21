# 03. User Roles & User Flows

| Field | Value |
| --- | --- |
| Document ID | DOC-03 |
| Phase | Planning |
| Owner | Nirob |
| Status | Draft |
| Version | 1.0 |
| Created | 2026-12-18 |
| Last updated | 2026-12-18 |

## 1. Roles

| Role | Description | Authenticated? |
| --- | --- | --- |
| Guest | Anonymous shopper with scoped basket and receipt access | No |
| Customer | Registered buyer | Yes |
| Admin | Staff account with assigned permissions | Yes |

## 2. Permission Matrix

| Action | Guest | Customer | Admin |
| --- | --- | --- | --- |
| Browse published products | Yes | Yes | Yes |
| Add to cart and checkout | Own basket | Own basket | Via separate shopper identity |
| View own orders | Scoped receipt | Account orders | By assigned grant |
| View all orders | No | No | orders.read |
| Manage products and stock | No | No | Separate catalog and inventory grants |
| Update order status | No | Cancel own eligible order | orders.transition |
| Submit returns and reviews | Assisted returns only | Own eligible lines | Manage requests by grant |
| Manage staff roles | No | No | roles.update and assignment grant |
| Inspect receipts and supplier returns | No | No | quality-control and purchase-returns grants |
| Record expense or supplier payment | No | No | Separate finance, expense and payable grants |
| Review order risk and COD batch | No | No | Distinct risk and payment reconciliation grants |
| Open support ticket | No | Own tickets | Authorized support queue |
| Change consent or request data | No | Own data | privacy.review and privacy.resolve |
| Review backup evidence | No | No | backup.read; restore is operator-only |
| Approve refunds | No | No | refunds.transition and approval grant |

## 3. Main Flows

### Flow: Account access

- **Actor** — Shopper
- **Precondition** — An unused email
- **Steps**
  1. Register.
  2. Verify email.
  3. Sign in.
  4. Merge guest basket.
- **Postcondition** — Customer can reuse the basket.
- **Diagram**

```mermaid
flowchart TD
 N0[Register] --> N1[Verify email] --> N2[Sign in] --> N3[Merge guest basket]
```

### Flow: Stock intake and quality

- **Actor** — Buyer and stock operator
- **Precondition** — Active supplier and SKU
- **Steps**
  1. Confirm purchase.
  2. Count received units.
  3. Post receipt to quarantine.
  4. Inspect units.
  5. Release accepted stock.
- **Postcondition** — Only accepted units become available and receipt liability posts once.
- **Diagram**

```mermaid
flowchart TD
 N0[Confirm purchase] --> N1[Count received units] --> N2[Post receipt to quarantine] --> N3[Inspect units] --> N4[Release accepted stock]
```

### Flow: COD checkout

- **Actor** — Guest or customer
- **Precondition** — Serviceable basket and COD eligibility
- **Steps**
  1. Select address.
  2. Review quote.
  3. Reserve units and assess order.
  4. Confirm COD.
  5. View receipt.
- **Postcondition** — Order confirmed with collection due; flagged order cannot pack.
- **Diagram**

```mermaid
flowchart TD
 N0[Select address] --> N1[Review quote] --> N2[Reserve units and assess order] --> N3[Confirm COD] --> N4[View receipt]
```

### Flow: Online checkout

- **Actor** — Guest or customer
- **Precondition** — Active payment provider
- **Steps**
  1. Review quote.
  2. Reserve stock and assess risk.
  3. Open gateway.
  4. Verify notification.
  5. Confirm order.
- **Postcondition** — One collection confirms one order; risk clearance controls packing.
- **Diagram**

```mermaid
flowchart TD
 N0[Review quote] --> N1[Reserve stock and assess risk] --> N2[Open gateway] --> N3[Verify notification] --> N4[Confirm order]
```

### Flow: Fulfillment

- **Actor** — Dispatcher
- **Precondition** — Confirmed order with cleared risk
- **Steps**
  1. Pick units.
  2. Pack order.
  3. Book parcel.
  4. Allocate receipt lot cost at handover.
  5. Track delivery.
- **Postcondition** — Dispatched units leave sellable stock; delivery recognizes revenue and COGS.
- **Diagram**

```mermaid
flowchart TD
 N0[Pick units] --> N1[Pack order] --> N2[Book parcel] --> N3[Allocate receipt lot cost at handover] --> N4[Track delivery]
```

### Flow: Failed delivery

- **Actor** — Dispatcher
- **Precondition** — Parcel cannot be delivered
- **Steps**
  1. Record failure.
  2. Request return.
  3. Receive parcel.
  4. Inspect units.
- **Postcondition** — Sellable units return to stock once.
- **Diagram**

```mermaid
flowchart TD
 N0[Record failure] --> N1[Request return] --> N2[Receive parcel] --> N3[Inspect units]
```

### Flow: Return and refund

- **Actor** — Customer and reviewer
- **Precondition** — Eligible delivered line
- **Steps**
  1. Request return.
  2. Approve return.
  3. Receive item.
  4. Inspect item and recover its cost.
  5. Verify repayment.
- **Postcondition** — Refund recorded once and eligible revenue and inventory adjustments posted.
- **Diagram**

```mermaid
flowchart TD
 N0[Request return] --> N1[Approve return] --> N2[Receive item] --> N3[Inspect item and recover its cost] --> N4[Verify repayment]
```

### Flow: Size exchange

- **Actor** — Customer and operator
- **Precondition** — Eligible line and same-price alternative
- **Steps**
  1. Choose replacement.
  2. Approve exchange.
  3. Inspect original.
  4. Reserve replacement.
  5. Dispatch replacement.
- **Postcondition** — Second parcel remains linked to original order.
- **Diagram**

```mermaid
flowchart TD
 N0[Choose replacement] --> N1[Approve exchange] --> N2[Inspect original] --> N3[Reserve replacement] --> N4[Dispatch replacement]
```

### Flow: Merchandising

- **Actor** — Editor
- **Precondition** — Valid images and variant price
- **Steps**
  1. Prepare draft.
  2. Check size guide.
  3. Publish garment.
  4. Refresh catalog.
- **Postcondition** — Shopper sees published options.
- **Diagram**

```mermaid
flowchart TD
 N0[Prepare draft] --> N1[Check size guide] --> N2[Publish garment] --> N3[Refresh catalog]
```

### Flow: Supplier invoice and payment

- **Actor** — Finance operator
- **Precondition** — Owned receipts recorded
- **Steps**
  1. Review receipt obligations.
  2. Match supplier invoice.
  3. Verify external payment.
  4. Post allocation.
- **Postcondition** — Supplier balance reflects payment once.
- **Diagram**

```mermaid
flowchart TD
 N0[Review receipt obligations] --> N1[Match supplier invoice] --> N2[Verify external payment] --> N3[Post allocation]
```

### Flow: Supplier return

- **Actor** — Buyer and warehouse operator
- **Precondition** — Owned receipt lot with eligible free units
- **Steps**
  1. Request return.
  2. Approve and hold units.
  3. Verify physical handover.
  4. Complete and record credit.
- **Postcondition** — Stock and supplier balance decrease in one transaction.
- **Diagram**

```mermaid
flowchart TD
 N0[Request return] --> N1[Approve and hold units] --> N2[Verify physical handover] --> N3[Complete and record credit]
```

### Flow: Expense and finance reporting

- **Actor** — Finance operator
- **Precondition** — Verified expense evidence and posted order events
- **Steps**
  1. Record draft expense.
  2. Review and post.
  3. Choose period.
  4. Inspect profit sources.
- **Postcondition** — Expense is included once and original history remains.
- **Diagram**

```mermaid
flowchart TD
 N0[Record draft expense] --> N1[Review and post] --> N2[Choose period] --> N3[Inspect profit sources]
```

### Flow: Courier settlement

- **Actor** — Finance operator
- **Precondition** — Verified courier statement
- **Steps**
  1. Record batch and lines.
  2. Match tracking and COD receipts.
  3. Review unmatched lines.
  4. Confirm totals.
- **Postcondition** — Only valid matches reconcile, fees post once.
- **Diagram**

```mermaid
flowchart TD
 N0[Record batch and lines] --> N1[Match tracking and COD receipts] --> N2[Review unmatched lines] --> N3[Confirm totals]
```

### Flow: Recover inactive cart

- **Actor** — Customer and scheduler
- **Precondition** — Unconverted cart and verified consent
- **Steps**
  1. Detect inactivity.
  2. Check consent.
  3. Send one-time link.
  4. Authenticate and restore.
  5. Reprice basket.
- **Postcondition** — Customer can resume checkout without holding inventory.
- **Diagram**

```mermaid
flowchart TD
 N0[Detect inactivity] --> N1[Check consent] --> N2[Send one-time link] --> N3[Authenticate and restore] --> N4[Reprice basket]
```

### Flow: Risk review

- **Actor** — Risk reviewer
- **Precondition** — Flagged order
- **Steps**
  1. Read stored rule hits.
  2. Verify order.
  3. Approve or reject.
  4. Clear hold or cancel.
- **Postcondition** — Packing requires approval and normal fulfillment eligibility.
- **Diagram**

```mermaid
flowchart TD
 N0[Read stored rule hits] --> N1[Verify order] --> N2[Approve or reject] --> N3[Clear hold or cancel]
```

### Flow: Support conversation

- **Actor** — Customer and staff
- **Precondition** — Authenticated customer
- **Steps**
  1. Open ticket.
  2. Assign operator.
  3. Reply.
  4. Resolve.
- **Postcondition** — Only authorized participants can read conversation.
- **Diagram**

```mermaid
flowchart TD
 N0[Open ticket] --> N1[Assign operator] --> N2[Reply] --> N3[Resolve]
```

### Flow: Privacy request

- **Actor** — Customer and privacy reviewer
- **Precondition** — Recently authenticated account
- **Steps**
  1. Request export or deletion.
  2. Verify identity.
  3. Review retention.
  4. Process and record outcome.
- **Postcondition** — Customer receives access or reasoned result.
- **Diagram**

```mermaid
flowchart TD
 N0[Request export or deletion] --> N1[Verify identity] --> N2[Review retention] --> N3[Process and record outcome]
```

### Flow: Backup verification

- **Actor** — Release operator
- **Precondition** — Approved encrypted backup
- **Steps**
  1. Restore in isolation.
  2. Check amounts balances and events.
  3. Reconcile external effects.
  4. Record result.
- **Postcondition** — Production writes resume only after authorized recovery.
- **Diagram**

```mermaid
flowchart TD
 N0[Restore in isolation] --> N1[Check amounts balances and events] --> N2[Reconcile external effects] --> N3[Record result]
```

## 4. Edge Cases & Failure Handling

| Scenario | System behavior | User message |
| --- | --- | --- |
| Gateway failure or cancellation | Allow retry before hold expiry | Payment incomplete. Check the order before retrying. |
| Delayed callback | Show pending and reconcile | We are checking your payment. |
| Unavailable SKU | Roll back the whole allocation | Choose another size or update your cart. |
| Price change | Invalidate quote and show differences | Review the updated total. |
| Cart merge | Combine once and flag excess | Check quantities before checkout. |
| Duplicate submission | Return original receipt | Your order was already placed. |
| Session expiry | Renew once or require sign-in | Sign in again to continue. |
| Late payment after expiry | Flag for review without restoring stock | Payment received. Support will verify your order. |
| Receipt partly defective | Quarantine remaining units; count rejected separately | Inspection required for remaining units. |
| Supplier return approval exceeds free lot | Reject without creating a second claim | Refresh the available quantity. |
| Courier statement mismatch | Keep line unmatched and fee unposted | Review courier reference and amount. |
| Risk blocked order | Reject packing even if paid | Manual order review is pending. |
| Consent withdrawn before send | Suppress queued reminder | Preference saved. |
| Expired recovery link | Do not restore or expose another cart | Return to the store and sign in. |
| Privacy identity not verified | Keep request pending or reject with reason | Verify account ownership to continue. |

## 5. State Machines

**Order status**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | awaiting_payment | Submit online order | Shopper |
| New | confirmed | Eligible COD | Shopper |
| awaiting_payment | confirmed | Verified payment before expiry | System |
| awaiting_payment | expired | Hold deadline | Scheduler |
| awaiting_payment, confirmed, packed | cancelled | Cancel and void any booking before handover | Owner or staff |
| confirmed | packed | Pick complete and risk cleared | Staff |
| packed | dispatched | Carrier handover, risk cleared and cost captured | Staff |
| dispatched | delivered | Verified delivery | System |
| dispatched | returned | All dispatched units returned and inspected | Staff |
| dispatched | partially_returned | All units accounted for across delivered and inspected RTO parcels | Staff |
| dispatched | lost | Verified parcel loss; review paid refund | Staff |

**Payment status**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | pending | Online attempt or COD due | System |
| pending | paid | Verified capture or COD collection | System or finance |
| pending | failed | Provider confirms failure | System |
| pending | void | Uncollected order cancelled or returned | System |
| pending, failed, void | review | Late or mismatched receipt | System |
| review | paid | Matched to eligible unpaid order | Finance |
| review | resolved | Surplus reversed with proof | Finance |
| paid, partially_refunded | partially_refunded | Verified partial credit | Finance |
| paid, partially_refunded | refunded | All captured funds returned | Finance |

**Shipment status**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | booked | Carrier reference assigned | Dispatcher |
| booked | cancelled | Booking voided | Dispatcher |
| booked | dispatched | Physical handover | Dispatcher |
| dispatched | failed, delivered | Verified event | System |
| dispatched, failed, rto | lost | Verified carrier loss | Dispatcher |
| failed | dispatched, rto | Retry or send back | Dispatcher |
| dispatched | rto | Staff verifies carrier return evidence | Dispatcher |
| rto | returned | Receipt and inspection | Warehouse |

**Inspection**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | pending | Claim uninspected quarantine | Inspector |
| pending | completed | Record accepted and rejected counts | Inspector |
| pending | cancelled | Release incomplete claim | Inspector |

**Purchase return**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | requested | Request eligible lot units | Buyer |
| requested | approved | Hold approved units | Reviewer |
| requested | rejected | Record rejection | Reviewer |
| approved | cancelled | Release holds | Reviewer |
| approved | completed | Verify handover, remove stock and credit supplier | Warehouse |

**Risk review**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | clear or pending | Automatic rule assessment | System |
| pending | approved | Manual clearance | Reviewer |
| pending | rejected | Cancel before handover and review paid refund | Reviewer |

**COD statement**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | pending | Record verified batch totals | Finance |
| pending, partial | partial | Some lines matched or disputed | Finance or scheduler |
| pending, partial | reconciled | Every collection matched and totals agree | Finance or scheduler |

**Expense**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | draft | Record expense | Finance |
| draft | posted | Review and post | Authorized finance |
| posted | reversed | Post compensating correction | Authorized finance |

**Cart recovery**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | detected | Inactive unconverted cart | Scheduler |
| detected | reminded | Verified consent and eligible channel | Worker |
| detected, reminded | recovered | Valid owner consumes token | Shopper |
| detected, reminded | expired | Deadline, withdrawal or conversion | Scheduler |

**Support ticket**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | open | Submit ticket | Customer |
| open | in_progress | Assign or begin review | Support |
| open, in_progress | resolved | Provide resolution | Support |
| resolved | closed | Confirm closure | Support |
| resolved | in_progress | Reopen issue | Support |

**Privacy request**

| From | To | Triggered by | Allowed role |
| --- | --- | --- | --- |
| New | pending | Verified signed-in request | Customer |
| pending | processing | Approve after identity and retention review | Privacy reviewer |
| pending | rejected | Record reason | Privacy reviewer |
| processing | completed | Export or eligible anonymization succeeds | Worker |

A retry creates a separate payment attempt. Lock the order when expiry and verification compete. Record returns and exchanges separately after delivery. A replacement shipment changes only its own tracking history and adds replacement COGS on delivery. It does not create a second merchandise sale. Quarantine and risk hold are independent of order and payment status.
