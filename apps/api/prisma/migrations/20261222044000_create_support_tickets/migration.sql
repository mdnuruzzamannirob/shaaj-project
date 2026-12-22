BEGIN;

CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL PRIMARY KEY,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "customer_id" UUID NOT NULL REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "order_id" UUID REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "assigned_to" UUID REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "closed_at" TIMESTAMPTZ,
    CONSTRAINT "support_tickets_status_check" CHECK ("status" IN ('open', 'in_progress', 'resolved', 'closed'))
);

CREATE TABLE "support_messages" (
    "id" UUID NOT NULL PRIMARY KEY,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ticket_id" UUID NOT NULL REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "author_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    "body" TEXT NOT NULL
);

CREATE INDEX "support_tickets_customer_id_created_at_id_idx" ON "support_tickets"("customer_id", "created_at", "id");
CREATE INDEX "support_tickets_order_id_idx" ON "support_tickets"("order_id");
CREATE INDEX "support_tickets_assigned_to_idx" ON "support_tickets"("assigned_to");
CREATE INDEX "support_messages_ticket_id_created_at_id_idx" ON "support_messages"("ticket_id", "created_at", "id");
CREATE INDEX "support_messages_author_id_idx" ON "support_messages"("author_id");

COMMIT;
