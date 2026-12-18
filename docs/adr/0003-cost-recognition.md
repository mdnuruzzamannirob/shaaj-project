# ADR-0003: Traceable receipt costs and operational profit

- Status: Proposed
- Date: 2026-12-18

## Context

Inventory is purchased from different suppliers at changing unit costs. Staff need consistent cost, outstanding balances and profitability across receipt, shipment, return and refund.

## Options

1. FIFO receipt lots preserve the source cost and supplier return provenance.
2. Moving weighted-average cost is simpler for valuation but requires separate receipt tracking for supplier returns.

## Decision

Use FIFO among sellable receipt lots at each warehouse. Carry exact cost through transfer, shipment and recovered inventory. Recognize internal sales and COGS on verified delivery and record corrections as compensating events.

## Consequences

- Benefits: Original cost remains reproducible after price edits.
- Trade-offs / costs: Lot-level allocation and recovered cost quantities must be validated. The reports are internal operating summaries, not statutory accounts.
- Follow-up actions: Approve cost, tax and refund components with the owner; test partial inspection, transfer, delivery and return with exact paisa totals.

## Revisit When

The owner adopts a different costing or recognition policy.
