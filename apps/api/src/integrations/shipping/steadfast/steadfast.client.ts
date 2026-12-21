const baseUrl = "https://portal.packzy.com/api/v1/";

export class SteadfastRequestError extends Error {
  readonly uncertain: boolean;

  constructor(uncertain: boolean) {
    super("Steadfast request unavailable");
    this.uncertain = uncertain;
  }
}

export function createSteadfastClient(
  credentials: { apiKey: string; secretKey: string },
  send: typeof fetch,
) {
  return async (path: string, body?: object): Promise<unknown> => {
    try {
      const response = await send(new URL(path, baseUrl), {
        method: body ? "POST" : "GET",
        headers: {
          "Api-Key": credentials.apiKey,
          "Secret-Key": credentials.secretKey,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new SteadfastRequestError(Boolean(body));
      return (await response.json()) as unknown;
    } catch {
      throw new SteadfastRequestError(Boolean(body));
    }
  };
}
