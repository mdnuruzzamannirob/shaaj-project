import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "REFUNDS_ROLE",
  {
    "refunds.read": "Read customer refunds",
    "refunds.transition": "Approve and record independently verified refund evidence",
  },
  "Refund permissions",
);
