ALTER TABLE "returns" ADD COLUMN "cost_link_status" TEXT;

CREATE TABLE "return_cost_links" (
    "return_id" UUID NOT NULL,
    "cost_issue_id" UUID NOT NULL,
    "sellable" INTEGER NOT NULL,
    "damaged" INTEGER NOT NULL,
    CONSTRAINT "return_cost_links_pkey" PRIMARY KEY ("return_id", "cost_issue_id"),
    CONSTRAINT "return_cost_links_quantity_check" CHECK (sellable >= 0 AND damaged >= 0 AND (sellable > 0 OR damaged > 0)),
    CONSTRAINT "return_cost_links_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "returns"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "return_cost_links_cost_issue_id_fkey" FOREIGN KEY ("cost_issue_id") REFERENCES "cost_issues"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "return_cost_links_cost_issue_id_idx" ON "return_cost_links"("cost_issue_id");
