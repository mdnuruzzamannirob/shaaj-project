import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("PAYMENTS_ROLE", {
  "payments.read": "Read payment attempts and COD collection status",
  "payments.reconcile": "Record verified online payouts and read settlement history",
}, "Payment operator permissions");
