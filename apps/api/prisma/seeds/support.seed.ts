import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("SUPPORT_AGENT_ROLE", {
  "support.read": "Read unassigned or own assigned support tickets",
  "support.reply": "Reply to unassigned or own assigned support tickets",
}, "Support agent permissions");
