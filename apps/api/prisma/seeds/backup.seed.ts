import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "BACKUP_READER_ROLE",
  { "backup.read": "Read backup and restore verification metadata" },
  "Backup metadata permission",
);
