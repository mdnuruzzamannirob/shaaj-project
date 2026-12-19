import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "SUPPLIER_PAYABLES_ROLE",
  {
    "supplier-payables.read": "Read supplier payables and invoices",
    "supplier-payables.invoice": "Match supplier invoices to receipt liabilities",
    "supplier-payables.pay": "Record verified supplier payments",
  },
  "Supplier payables permissions",
);
