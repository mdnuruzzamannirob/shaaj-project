const sandbox = "https://sandbox.sslcommerz.com";

export function createSslcommerzClient(send: typeof fetch = fetch) {
  async function request(url: URL, init?: RequestInit): Promise<unknown> {
    const response = await send(url, {
      ...init, redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error("SSLCommerz sandbox request failed");
    return response.json();
  }
  return {
    postSession: (body: URLSearchParams) => request(new URL("/gwprocess/v4/api.php", sandbox), { method: "POST", body }),
    validatePayment(query: URLSearchParams) {
      const url = new URL("/validator/api/validationserverAPI.php", sandbox);
      url.search = query.toString();
      return request(url);
    },
  };
}
