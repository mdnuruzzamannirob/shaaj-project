# ADR-0002: Reserve at order submission

- Status: Proposed
- Date: 2026-12-18

## Context

Adding a shirt to a cart should not prevent another shopper from buying it. Waiting until dispatch risks overselling.

## Options

1. Reserve at submission and release abandoned orders. This needs expiry processing.
2. Deduct at cart add. Availability changes early but abandoned carts trap units.

## Decision

Create the hold with the order. Reduce physical stock only on handover.

## Consequences

- Benefits: Displayed stock reflects committed demand.
- Trade-offs / costs: Callbacks can race with expiry.
- Follow-up actions: Set the hold duration and test both event orders.

## Revisit When

Measured abandonment or provider delays make the hold window unreliable.
