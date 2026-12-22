import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("PRIVACY_REVIEWER_ROLE", {
  "privacy.review": "Read privacy request metadata",
  "privacy.resolve": "Resolve verified privacy access requests",
}, "Privacy reviewer permissions");
