const sandboxBase = "https://tokenized.sandbox.bka.sh/v2/tokenized-checkout/";

export class BkashRequestError extends Error {
  constructor() { super("bKash sandbox request failed"); }
}

export function createBkashClient(send: typeof fetch = fetch) {
  return async (path: string, headers: Record<string, string>, body: object): Promise<unknown> => {
    try {
      const response = await send(new URL(path, sandboxBase), {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
        headers: { Accept: "application/json", "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      if (response.ok) return await response.json();
    } catch {
      throw new BkashRequestError();
    }
    throw new BkashRequestError();
  };
}
