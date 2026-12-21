import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions("EXPENSE_EDITOR_ROLE", {
  "expenses.read": "Read operating expense records and categories",
  "expenses.category": "Manage expense categories",
  "expenses.create": "Create operating expense drafts",
  "expenses.update": "Edit operating expense drafts",
}, "Expense editor permissions");
