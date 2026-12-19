import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "INVENTORY_OPERATOR_ROLE",
  {
    "warehouses.read": "Read warehouses",
    "warehouses.create": "Create warehouses",
    "warehouses.update": "Edit warehouses",
    "inventory.read": "Read stock balances",
    "inventory.update": "Edit stock thresholds",
  },
  "Inventory permissions",
);
