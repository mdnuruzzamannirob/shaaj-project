import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "ORDERS_OPERATOR_ROLE",
  { "orders.transition": "Transition order status" },
  "Order transition permission",
);
