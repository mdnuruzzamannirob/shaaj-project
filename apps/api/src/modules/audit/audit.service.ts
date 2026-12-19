import type { Prisma } from "../../generated/prisma/client.ts";

const auditReasons = {
  "role.create": "Staff role created",
  "role.update": "Staff role changed",
  "staff.update": "Staff access changed",
  "setting.create": "Store setting created",
  "setting.update": "Store setting changed",
  "category.create": "Catalog category created",
  "category.update": "Catalog category changed",
  "product.create": "Product draft created",
  "product.update": "Product draft changed",
  "size-guide.create": "Size guide created",
  "size-guide.update": "Size guide changed",
  "attribute.create": "Variant attribute created",
  "attribute.update": "Variant attribute changed",
  "variant.create": "Product variant created",
  "variant.update": "Product variant changed",
  "collection.create": "Catalog collection created",
  "collection.update": "Catalog collection changed",
  "media.create": "Catalog image created",
  "price.create": "SKU price created",
  "price.update": "SKU price changed",
  "banner.create": "Catalog banner created",
  "banner.update": "Catalog banner changed",
  "lookbook.create": "Lookbook created",
  "lookbook.update": "Lookbook changed",
  "coupon.create": "Coupon created",
  "coupon.update": "Coupon changed",
  "supplier.create": "Supplier created",
  "supplier.update": "Supplier changed",
  "purchase.create": "Purchase draft created",
  "warehouse.create": "Warehouse created",
  "warehouse.update": "Warehouse changed",
  "inventory.update": "Stock threshold changed",
  "stock.adjust": "Stock balance corrected",
  "stock.transfer": "Sellable stock transferred",
  "inspection.claim": "Quarantine inspection claimed",
  "inspection.cancel": "Quarantine inspection cancelled",
  "inspection.complete": "Quarantine inspection completed",
  "inventory.damage": "Sellable stock marked damaged",
  "inventory.dispose": "Damaged stock disposed",
  "purchase.update": "Purchase draft changed",
  "purchase.confirm": "Purchase confirmed",
  "receipt.create": "Purchase receipt posted",
  "supplier-invoice.match": "Supplier invoice matched to receipts",
  "supplier-payment.record": "Verified supplier payment recorded",
} as const;

type AuditAction = keyof typeof auditReasons;

export async function recordStaffMutation(
  transaction: Prisma.TransactionClient,
  actorId: string,
  action: AuditAction,
  target: string,
): Promise<void> {
  await transaction.audit.create({ data: { actorId, action, target, reason: auditReasons[action] } });
}
