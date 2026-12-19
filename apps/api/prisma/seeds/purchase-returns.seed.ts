import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "PURCHASE_RETURNS_ROLE",
  {
    "purchase-returns.read": "Read supplier returns",
    "purchase-returns.create": "Request supplier returns",
    "purchase-returns.transition": "Review and transition supplier returns",
  },
  "Purchase returns permissions",
);
