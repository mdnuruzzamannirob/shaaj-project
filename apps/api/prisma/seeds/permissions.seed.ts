import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "AUDIT_READER_ROLE",
  { "audit.read": "Read staff mutation history" },
  "Audit read permission",
);
