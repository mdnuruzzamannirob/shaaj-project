import type { Prisma } from "../../../generated/prisma/client.ts";
import type { ImageStorage } from "../../../infrastructure/storage/interfaces/storage-provider.interface.ts";
import type { selection } from "../banners.repository.ts";

export function presentBanner(
  { media, ...banner }: Prisma.BannerGetPayload<{ select: typeof selection }>,
  storage?: ImageStorage,
) {
  return { ...banner, imageUrl: storage?.publicUrl(media.objectKey) ?? null, altText: media.altText };
}
