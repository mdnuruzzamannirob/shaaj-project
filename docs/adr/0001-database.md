# ADR-0001: PostgreSQL and Prisma

- Status: Accepted
- Date: 2026-12-18

## Context

Checkout writes related order, line, reservation and payment records together. Concurrent submissions must respect the same inventory balance.

## Options

1. PostgreSQL with Prisma gives typed relations and transactions. Partial indexes require reviewed migrations.
2. A document store makes standalone catalogs flexible but complicates cross-record constraints.

## Decision

Use PostgreSQL as the transactional store and Prisma for migrations and typed queries.

## Consequences

- Benefits: Database constraints protect relationships.
- Trade-offs / costs: Lock ordering and migrations need explicit tests.
- Follow-up actions: Run concurrent reservation and rollback tests.

## Revisit When

A measured workload no longer fits the current transaction model.
