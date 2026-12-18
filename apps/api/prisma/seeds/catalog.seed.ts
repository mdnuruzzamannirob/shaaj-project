import { grantOperatorPermissions } from "./role-permissions.ts";

await grantOperatorPermissions(
  "CATALOG_EDITOR_ROLE",
  {
    "products.read": "Read product drafts",
    "products.create": "Create product drafts",
    "products.update": "Edit product drafts",
    "categories.read": "Read catalog categories",
    "categories.create": "Create catalog categories",
    "categories.update": "Edit catalog categories",
    "size-guides.read": "Read size guides",
    "size-guides.create": "Create size guides",
    "size-guides.update": "Edit size guides",
    "attributes.read": "Read variant attributes",
    "attributes.create": "Create variant attributes",
    "attributes.update": "Edit variant attributes",
    "variants.read": "Read product variants",
    "variants.create": "Create product variants",
    "variants.update": "Edit product variants",
    "collections.read": "Read catalog collections",
    "collections.create": "Create catalog collections",
    "collections.update": "Edit catalog collections",
    "media.read": "Read catalog images",
    "media.create": "Upload catalog images",
  },
  "Catalog editor permissions",
);
