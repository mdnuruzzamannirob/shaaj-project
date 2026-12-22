import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("EXPENSE_POSTER_ROLE", {
  "expenses.read": "Read operating expense records and categories",
  "expenses.post": "Post and reverse operating expenses",
}, "Expense posting permissions");
