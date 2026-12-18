import { Prisma, type PrismaClient } from "../../../generated/prisma/client.ts";

export function productNameMatches(query: string): Prisma.Sql {
  return Prisma.sql`catalog_product_name_vector(names) @@ plainto_tsquery('simple'::regconfig, ${query.normalize("NFC")})`;
}

type ProductListRow = {
  id: string;
  slug: string;
  names: Prisma.JsonValue;
  featured: boolean;
  status: string;
};

export async function searchAdminProducts(
  prisma: PrismaClient,
  { q, status, page, limit }: { q: string; status?: string; page: number; limit: number },
) {
  const byNameOrSlug = q ? Prisma.sql`
    WHERE id IN (
      SELECT id FROM products WHERE ${productNameMatches(q)}
      UNION
      SELECT id FROM products WHERE strpos(slug, lower(${q})) > 0
    )
  ` : Prisma.empty;
  const scope = status ? Prisma.sql`WHERE status = ${status}` : Prisma.empty;
  const source = Prisma.sql`SELECT id, slug, names, featured, status FROM products ${byNameOrSlug}`;
  const [total, products] = await prisma.$transaction([
    prisma.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count FROM (${source}) AS matches ${scope}`,
    prisma.$queryRaw<ProductListRow[]>`
      SELECT * FROM (${source}) AS matches ${scope}
      ORDER BY slug ASC OFFSET ${(page - 1) * limit} LIMIT ${limit}
    `,
  ]);
  return { total: total[0].count, items: products.map((product) => ({ ...product, price: null })), page, limit };
}
