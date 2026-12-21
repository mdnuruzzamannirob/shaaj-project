import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "RETURNS_ROLE",
  {
    "returns.read": "Read customer return claims",
    "returns.create": "Request returns for verified guest orders",
    "returns.transition": "Review customer return claims",
    "exchanges.read": "Read customer replacement requests",
    "exchanges.transition": "Reserve or reject customer replacements",
  },
  "Customer returns permissions",
);
