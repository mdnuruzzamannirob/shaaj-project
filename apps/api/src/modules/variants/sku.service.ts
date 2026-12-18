import { createHash } from "node:crypto";

function segment(value: string, length: number, fallback: string): string {
  const normalized = value.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return normalized.slice(0, length).replace(/-+$/g, "") || fallback;
}

export function generateSku(product: { id: string; slug: string }, options: { size: string; color: string }): string {
  const digest = createHash("sha256")
    .update(JSON.stringify([product.id, options.size, options.color]))
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
  return [
    segment(product.slug, 24, "PRODUCT"),
    segment(options.color, 12, "COLOR"),
    segment(options.size, 12, "SIZE"),
    digest,
  ].join("-");
}
