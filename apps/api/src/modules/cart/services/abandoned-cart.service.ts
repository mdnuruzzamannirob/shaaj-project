import type { PrismaClient } from "../../../generated/prisma/client.ts";
import { cartInactivitySeconds } from "../../../config/cart-recovery.config.ts";
import { claimInactiveCart, closeAbandonedEpisodes, expireInactiveGuestEpisodes, insertInactiveEpisode } from "../repositories/abandoned-cart.repository.ts";

export async function detectInactiveCarts(prisma: PrismaClient, seconds: number, at = new Date()) {
  const cutoff = new Date(at.getTime() - cartInactivitySeconds.parse(seconds) * 1000);
  await prisma.$transaction((tx) => expireInactiveGuestEpisodes(tx, at));
  for (let count = 0; count < 25; count++) {
    const detected = await prisma.$transaction(async (tx) => {
      const cart = await claimInactiveCart(tx, cutoff, at);
      if (!cart) return false;
      await closeAbandonedEpisodes(tx, cart.id, "resumed");
      await insertInactiveEpisode(tx, cart, at);
      return true;
    });
    if (!detected) return count;
  }
  return 25;
}
