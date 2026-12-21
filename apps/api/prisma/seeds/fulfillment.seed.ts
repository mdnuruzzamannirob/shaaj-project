import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("FULFILLMENT_ROLE", {
  "shipping.sync": "Read verified carrier tracking evidence",
  "shipments.read": "Read shipment plans and handover status",
  "shipments.create": "Prepare manually verified shipment references",
  "shipments.transition": "Cancel prepared manual shipments or record evidenced FIFO handover",
}, "Fulfillment permissions");
