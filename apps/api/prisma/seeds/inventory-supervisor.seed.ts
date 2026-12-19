import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "INVENTORY_SUPERVISOR_ROLE",
  {
    "inventory.read": "Read stock balances",
    "inventory.damage": "Record damaged stock and approve disposal",
  },
  "Inventory supervisor permissions",
);
