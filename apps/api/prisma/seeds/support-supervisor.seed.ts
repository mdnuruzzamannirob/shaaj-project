import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("SUPPORT_SUPERVISOR_ROLE", {
  "support.assign": "Assign or unassign support tickets",
  "support.status": "Change support ticket status",
}, "Support supervisor permissions");
