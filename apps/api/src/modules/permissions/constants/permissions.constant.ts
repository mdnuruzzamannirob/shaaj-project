export const adminManagementGrants = ["roles.assign", "roles.update", "users.update"] as const;

export const staffEditorPermissions = {
  "permissions.read": "Read the permission catalog",
  "roles.read": "Read staff roles",
  "roles.create": "Create staff roles",
  "roles.update": "Edit staff roles",
  "roles.assign": "Assign staff roles and delegate held permissions",
  "users.read": "Read staff accounts",
  "users.update": "Edit staff access",
} as const;
