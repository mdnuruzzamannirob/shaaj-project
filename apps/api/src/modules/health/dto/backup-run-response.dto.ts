type BackupRunSummary = {
  id: string;
  kind: string;
  status: string;
  completedAt: Date | null;
};

export function backupRunPage(items: BackupRunSummary[], page: number, limit: number, total: number) {
  return {
    items: items.map(({ id, kind, status, completedAt }) => ({ id, kind, status, completedAt })),
    page, limit, total,
  };
}
