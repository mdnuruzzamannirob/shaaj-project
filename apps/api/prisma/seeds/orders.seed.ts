import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "ORDERS_READER_ROLE",
  { "orders.read": "Read order details and invoices" },
  "Order read permission",
);
