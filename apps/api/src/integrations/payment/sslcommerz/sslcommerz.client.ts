const sandbox = "https://sandbox.sslcommerz.com";

export function createSslcommerzClient(send: typeof fetch = fetch) {
  return async function postSession(body: URLSearchParams): Promise<unknown> {
    const response = await send(new URL("/gwprocess/v4/api.php", sandbox), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { Accept: "application/json" }, body,
    });
    if (!response.ok) throw new Error("SSLCommerz sandbox request failed");
    return response.json();
  };
}
