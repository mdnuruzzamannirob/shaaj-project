import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("CART_RECOVERY_READER_ROLE", {
  "cart.recovery.read": "Read inactive-cart lifecycle and reminder state without contact details",
}, "Cart recovery reader permission");
