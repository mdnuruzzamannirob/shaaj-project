const sandbox = "https://courier-api-sandbox.pathao.com";
export class PathaoRequestError extends Error {
  readonly uncertain: boolean;
  readonly unauthorized: boolean;
  constructor(uncertain = false, unauthorized = false) { super("Pathao sandbox request unavailable"); this.uncertain = uncertain; this.unauthorized = unauthorized; }
}
export function createPathaoClient(send: typeof fetch) {
  return async (path: string, method: "GET" | "POST", body?: object, token?: string) => {
    const booking = method === "POST" && path === "/aladdin/api/v1/orders";
    let response: Response;
    try {
      response = await send(new URL(path, sandbox), { method, headers: {
        Accept: "application/json", "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
      }, body: body && JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(8000) });
    } catch { throw new PathaoRequestError(booking); }
    if (!response.ok) throw new PathaoRequestError(booking && response.status >= 500, response.status === 401);
    try { return await response.json() as unknown; } catch { throw new PathaoRequestError(booking); }
  };
}
