import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "PROCUREMENT_OPERATOR_ROLE",
  {
    "suppliers.read": "Read supplier contacts",
    "suppliers.create": "Create supplier contacts",
    "suppliers.update": "Edit supplier contacts",
    "purchases.read": "Read purchase orders and history",
    "purchases.create": "Create draft purchase orders",
    "purchases.update": "Edit draft purchase orders",
    "purchases.confirm": "Confirm draft purchase orders",
    "purchases.receive": "Post counted purchase receipts",
  },
  "Procurement permissions",
);
