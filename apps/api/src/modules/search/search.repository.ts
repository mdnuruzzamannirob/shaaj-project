import { Prisma, type PrismaClient } from "../../generated/prisma/client.ts";
import { productNameMatches } from "../products/repositories/product-name.repository.ts";

import type { SearchProductsQuery } from "./schemas/search-products.schema.ts";

type Result = { id: string; slug: string; names: Prisma.JsonValue; price: bigint };
type Suggestion = { slug: string; names: Prisma.JsonValue };

const visible = Prisma.sql`
  p.status = 'published' AND p.published_at <= CURRENT_TIMESTAMP
  AND EXISTS (SELECT 1 FROM product_media AS m WHERE m.product_id = p.id)
`;
const order = {
  newest: Prisma.sql`published_at DESC, slug ASC`,
  "price-asc": Prisma.sql`price ASC, slug ASC`,
  "price-desc": Prisma.sql`price DESC, slug ASC`,
  sales: Prisma.sql`units_sold DESC, published_at DESC, slug ASC`,
};

export async function searchProducts(prisma: PrismaClient, filters: SearchProductsQuery) {
  const { q, listing, available, size, color, category, minPrice, maxPrice, page, limit } = filters;
  const sort = filters.sort ?? (listing === "best-sellers" ? "sales" : "newest");
  const ranksSales = sort === "sales";
  const salesColumn = ranksSales ? Prisma.sql`, SUM(sales.units) AS units_sold` : Prisma.empty;
  const salesJoin = ranksSales ? Prisma.sql`
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(ol.quantity), 0) AS units
      FROM order_lines AS ol
      JOIN orders AS o ON o.id = ol.order_id AND o.status = 'delivered' AND o.quote_id IS NOT NULL
      WHERE ol.variant_id = v.id
    ) AS sales
  ` : Prisma.empty;
  const salesMatch = listing === "best-sellers" ? Prisma.sql`HAVING SUM(sales.units) > 0` : Prisma.empty;
  const name = q ? Prisma.sql`AND ${productNameMatches(q)}` : Prisma.empty;
  const sizeMatch = size ? Prisma.sql`AND lower(normalize(v.options->>'size')) = lower(${size.normalize("NFC")})` : Prisma.empty;
  const colorMatch = color ? Prisma.sql`AND lower(normalize(v.options->>'color')) = lower(${color.normalize("NFC")})` : Prisma.empty;
  const minimum = minPrice === undefined ? Prisma.empty : Prisma.sql`AND amount.price >= ${BigInt(minPrice)}`;
  const maximum = maxPrice === undefined ? Prisma.empty : Prisma.sql`AND amount.price <= ${BigInt(maxPrice)}`;
  const categoryMatch = category ? Prisma.sql`
    AND EXISTS (
      SELECT 1 FROM product_categories AS pc JOIN categories AS c ON c.id = pc.category_id
      WHERE pc.product_id = p.id AND c.slug = ${category}
    )
  ` : Prisma.empty;

  const availabilityMatch = available === undefined ? Prisma.empty : Prisma.sql`
    AND EXISTS (
      SELECT 1 FROM stock AS s JOIN warehouses AS w ON w.id = s.warehouse_id AND w.active
      WHERE s.variant_id = v.id AND s.on_hand > s.reserved
    ) = ${available}
  `;
  const saleMatch = listing === "sale" ? Prisma.sql`AND sale_window.on_sale` : Prisma.empty;

  const candidates = Prisma.sql`
    SELECT p.id, p.slug, p.names, p.published_at, min(amount.price) AS price ${salesColumn}
    FROM products AS p
    JOIN variants AS v ON v.product_id = p.id AND v.active
    JOIN prices AS pr ON pr.variant_id = v.id
    CROSS JOIN LATERAL (
      SELECT pr.sale IS NOT NULL
        AND pr.starts_at <= CURRENT_TIMESTAMP AND CURRENT_TIMESTAMP < pr.ends_at AS on_sale
    ) AS sale_window
    CROSS JOIN LATERAL (
      SELECT CASE WHEN sale_window.on_sale THEN pr.sale ELSE pr.regular END AS price
    ) AS amount
    ${salesJoin}
    WHERE ${visible} ${name} ${categoryMatch} ${sizeMatch} ${colorMatch} ${minimum} ${maximum} ${saleMatch} ${availabilityMatch}
    GROUP BY p.id
    ${salesMatch}
  `;

  const [count, items] = await prisma.$transaction([
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM (${candidates}) AS matches`,
    prisma.$queryRaw<Result[]>`
      SELECT id, slug, names, price FROM (${candidates}) AS matches
      ORDER BY ${order[sort]} OFFSET ${(page - 1) * limit} LIMIT ${limit}
    `,
  ], { isolationLevel: "RepeatableRead" });
  return { items: items.map((item) => ({ ...item, price: Number(item.price) })), page, limit, total: count[0].total };
}

export async function suggestProducts(prisma: PrismaClient, q: string, page: number, limit: number) {
  if (!q) return { items: [], page, limit, total: 0 };
  const normalized = q.normalize("NFC");
  const matches = await prisma.$queryRaw<Suggestion[]>`
    SELECT p.slug, p.names FROM products AS p
    WHERE ${visible}
      AND EXISTS (SELECT 1 FROM variants AS v JOIN prices AS pr ON pr.variant_id = v.id WHERE v.product_id = p.id AND v.active)
      AND (
        starts_with(lower(normalize(coalesce(p.names->>'en', ''))), lower(${normalized}))
        OR starts_with(lower(normalize(coalesce(p.names->>'bn', ''))), lower(${normalized}))
        OR ${productNameMatches(q)}
      )
    ORDER BY p.featured DESC, p.published_at DESC, p.slug ASC
    LIMIT 10
  `;
  return { items: matches.slice((page - 1) * limit, page * limit), page, limit, total: matches.length };
}
