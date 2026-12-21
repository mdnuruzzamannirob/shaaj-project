import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("RISK_RULES_ROLE", {
  "fraud-prevention.rules.read": "Read operational risk rule versions",
  "fraud-prevention.rules.update": "Create, activate and retire operational risk rule versions",
}, "Risk rules permissions");
