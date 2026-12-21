const baseUrl = "https://sandbox.redx.com.bd/v1.0.0-beta/";

export class RedxRequestError extends Error {
  readonly uncertain: boolean;

  constructor(uncertain: boolean) {
    super("REDX sandbox request unavailable");
    this.uncertain = uncertain;
  }
}

export function createRedxClient(token: string, send: typeof fetch) {
  return async (path: string, body?: object): Promise<unknown> => {
    try {
      const response = await send(new URL(path, baseUrl), {
        method: body ? "POST" : "GET",
        headers: {
          "API-ACCESS-TOKEN": `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new RedxRequestError(Boolean(body));
      return await response.json() as unknown;
    } catch {
      throw new RedxRequestError(Boolean(body));
    }
  };
}
