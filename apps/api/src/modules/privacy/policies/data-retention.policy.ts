const dayMs = 24 * 60 * 60 * 1000;
export const proofGraceMs = 7 * dayMs;
export const anonymousVisitRetentionMs = 90 * dayMs;
export const retentionBatchSize = 100;
export const retentionIntervalMs = 60 * 60 * 1000;

export const retentionCategories = ["tokens", "refreshProofs", "guestCarts", "recoveryProofs", "visits"] as const;
export type RetentionCategory = typeof retentionCategories[number];

export interface RetentionPolicy {
  mode: "report-only" | "apply";
  holds: ReadonlySet<string>;
}

export function loadRetentionPolicy(env: NodeJS.ProcessEnv): RetentionPolicy | undefined {
  const mode = env.PRIVACY_RETENTION_MODE?.trim() || "off";
  if (mode === "off") return undefined;
  if (mode !== "report-only" && mode !== "apply") {
    throw new Error("Set PRIVACY_RETENTION_MODE to off, report-only, or apply");
  }
  const holds = env.PRIVACY_RETENTION_HOLDS?.split(",").map((category) => category.trim()).filter(Boolean) ?? [];
  const categories = new Set<string>(retentionCategories);
  if (holds.some((category) => !categories.has(category))) {
    throw new Error("PRIVACY_RETENTION_HOLDS contains an unknown cleanup category");
  }
  return { mode, holds: new Set(holds) };
}
