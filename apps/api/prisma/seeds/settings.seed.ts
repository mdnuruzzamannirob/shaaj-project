import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "SETTINGS_OPERATOR_ROLE",
  {
    "settings.read": "Read protected store settings",
    "settings.create": "Create store settings",
    "settings.update": "Update store settings",
  },
  "Settings permissions",
);
