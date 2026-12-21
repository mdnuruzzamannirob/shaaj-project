import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("RISK_REVIEW_ROLE", {
  "fraud-prevention.review": "Read operational order risk review evidence",
  "fraud-prevention.decide": "Approve or reject operational order risk reviews",
}, "Risk review permissions");
