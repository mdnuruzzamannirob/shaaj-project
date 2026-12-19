import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "PROCUREMENT_OPERATOR_ROLE",
  {
    "suppliers.read": "Read supplier contacts",
    "suppliers.create": "Create supplier contacts",
    "suppliers.update": "Edit supplier contacts",
    "purchases.read": "Read purchase history",
  },
  "Procurement permissions",
);
