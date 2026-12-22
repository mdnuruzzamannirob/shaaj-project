export const reviewRequestFields = {
  id: true, customerId: true, kind: true, status: true, createdAt: true,
  reason: true, reviewerId: true, resolvedAt: true,
} as const;

export function dataRequestResponse(request: { id: string; status: string }) {
  return { id: request.id, status: request.status };
}
