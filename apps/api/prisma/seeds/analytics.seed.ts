import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "ANALYTICS_ROLE",
  { "analytics.read": "Read sales and store analytics" },
  "Analytics permissions",
);
