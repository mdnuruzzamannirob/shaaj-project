import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "FINANCE_READER_ROLE",
  { "finance.read": "Read inventory cost valuation" },
  "Finance read permission",
);
