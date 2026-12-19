import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "INVENTORY_OPERATOR_ROLE",
  {
    "warehouses.read": "Read warehouses",
    "warehouses.create": "Create warehouses",
    "warehouses.update": "Edit warehouses",
    "inventory.read": "Read stock balances",
    "inventory.update": "Edit stock thresholds",
    "inventory.adjust": "Correct stock with recorded evidence",
    "inventory.transfer": "Transfer sellable stock while preserving lot costs",
    "movements.read": "Read the stock movement ledger",
  },
  "Inventory permissions",
);
