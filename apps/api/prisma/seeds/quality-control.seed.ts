import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "QUALITY_CONTROL_ROLE",
  {
    "quality-control.read": "Read lot inspections",
    "quality-control.inspect": "Claim or cancel lot inspections",
    "quality-control.complete": "Record lot inspection results",
  },
  "Quality control permissions",
);
