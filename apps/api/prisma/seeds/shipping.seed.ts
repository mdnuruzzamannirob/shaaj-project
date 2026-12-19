import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("SHIPPING_OPERATOR_ROLE", {
  "zones.read": "Read delivery zones",
  "zones.create": "Create delivery zones",
  "zones.update": "Update delivery zones",
  "shipping-methods.read": "Read shipping methods",
  "shipping-methods.create": "Create shipping methods",
  "shipping-methods.update": "Update shipping methods",
}, "Shipping permissions");
