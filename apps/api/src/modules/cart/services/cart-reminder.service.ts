import { createHash, randomBytes } from "node:crypto";
import { reminderCooldownMs, reminderInactivityMs, reminderLifetimeMs } from "../../../config/cart-recovery.config.ts";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client.ts";
import { lockNotificationPreferences } from "../../notifications/notifications.repository.ts";
import { notificationPreferences } from "../../notifications/services/notification-preference.service.ts";
import { ProcurementWriteError, writeProcurement } from "../../procurement/procurement-write.ts";
import { currentPolicyVersion, latestConsent, PrivacyRequestError } from "../../privacy/services/consent.service.ts";
import { findRecentReminder, findReminderEpisode, finishReminder, flagExpiredReminderClaims, lockReminderCart, nextQueuedReminder, updateReminder } from "../repositories/abandoned-cart.repository.ts";

type Episode = NonNullable<Awaited<ReturnType<typeof findReminderEpisode>>>;

async function eligibleRecipient(tx: Prisma.TransactionClient, episode: Episode, now: Date, lockCustomer = true) {
  const { cart } = episode;
  const customer = cart.customer;
  if (!customer || cart.status !== "open" || episode.status !== "detected" || cart._count.lines === 0 ||
      Number(cart.lastActivityAt) !== Number(episode.activityAt) ||
      now.getTime() - Number(episode.activityAt) < reminderInactivityMs ||
      !customer.user.verifiedAt || customer.user.status !== "ACTIVE") return null;

  const locked = lockCustomer ? await lockNotificationPreferences(tx, customer.id) : customer;
  if (!locked || !notificationPreferences(locked.preferences).emailEnabled) return null;
  try {
    const version = await currentPolicyVersion(tx);
    return (await latestConsent(tx, customer.id, "cart_recovery", version))?.granted ? customer : null;
  } catch (error) {
    if (error instanceof PrivacyRequestError && error.status === 503) return null;
    throw error;
  }
}

export async function isCartReminderEligible(prisma: PrismaClient, id: string) {
  const episode = await findReminderEpisode(prisma, id);
  if (!episode || episode.reminderState !== "not_queued") return false;
  const now = new Date();
  const customer = await eligibleRecipient(prisma, episode, now, false);
  return !!customer && !await findRecentReminder(prisma, customer.id, new Date(now.getTime() - reminderCooldownMs));
}

export function queueCartReminder(prisma: PrismaClient, actor: { userId: string; sessionId: string }, id: string, key: string) {
  return writeProcurement(prisma, actor, key, {
    collection: "abandoned-carts", operation: "transition", permission: "cart.recovery.send",
    action: "cart.reminder-queue", id, data: {},
  }, async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock_shared(102717, 17)`;
    await lockReminderCart(tx, id);
    const episode = await findReminderEpisode(tx, id);
    if (!episode) throw new ProcurementWriteError(404);
    const now = new Date();
    const customer = episode.reminderState === "not_queued" && await eligibleRecipient(tx, episode, now);
    if (!customer) throw new ProcurementWriteError(409);
    if (await findRecentReminder(tx, customer.id, new Date(now.getTime() - reminderCooldownMs))) {
      throw new ProcurementWriteError(409);
    }
    await updateReminder(tx, id, { reminderState: "queued", reminderQueuedAt: now });
    return { id, message: "Reminder queued" };
  });
}

export async function processCartReminder(prisma: PrismaClient, origin: URL, send: (to: string, message: string) => Promise<void>) {
  await flagExpiredReminderClaims(prisma, new Date(Date.now() - 2 * reminderLifetimeMs));
  const notice = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock_shared(102717, 17)`;
    const next = await nextQueuedReminder(tx);
    if (!next) return null;
    const episode = await findReminderEpisode(tx, next.id);
    if (!episode) return null;
    const now = new Date();
    const customer = episode.reminderQueuedAt && now.getTime() - Number(episode.reminderQueuedAt) < reminderLifetimeMs &&
      await eligibleRecipient(tx, episode, now);
    if (!customer || await findRecentReminder(tx, customer.id, new Date(now.getTime() - reminderCooldownMs), episode.id)) {
      await updateReminder(tx, episode.id, { reminderState: "suppressed" });
      return null;
    }

    const token = randomBytes(32).toString("base64url");
    const url = new URL(customer.locale === "bn" ? "/bn/cart/recover" : "/en/cart/recover", origin);
    url.hash = new URLSearchParams({ token }).toString();
    await updateReminder(tx, episode.id, {
      reminderState: "sending", recoveryDigest: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(now.getTime() + reminderLifetimeMs),
    });
    const message = customer.locale === "bn"
      ? `আপনার কার্টে পণ্য আছে। কার্টে ফিরতে এই লিংকটি ব্যবহার করুন: ${url}`
      : `You still have items in your cart. Return to your cart: ${url}`;
    return { id: episode.id, email: customer.user.email, message };
  });
  if (!notice) return false;

  let reminderState: "sent" | "review" = "sent";
  try {
    await send(notice.email, notice.message);
  } catch {
    // An ambiguous SMTP result is never retried automatically.
    reminderState = "review";
  }
  await finishReminder(prisma, notice.id, reminderState);
  return true;
}
