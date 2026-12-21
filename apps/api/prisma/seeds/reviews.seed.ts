import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "REVIEWS_ROLE",
  { "reviews.read": "Read buyer reviews", "reviews.transition": "Moderate buyer reviews" },
  "Buyer review permissions",
);
