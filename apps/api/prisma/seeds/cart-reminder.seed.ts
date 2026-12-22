import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("CART_RECOVERY_SENDER_ROLE", {
  "cart.recovery.send": "Queue recovery emails for eligible inactive carts",
}, "Cart recovery sender permission");
