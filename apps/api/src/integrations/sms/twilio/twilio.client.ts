export function createTwilioClient(settings: { accountSid: string; authToken: string; from: string }, send: typeof fetch) {
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${settings.accountSid}/Messages.json`;
  const authorization = `Basic ${Buffer.from(`${settings.accountSid}:${settings.authToken}`).toString("base64")}`;
  return (to: string, body: string) => send(endpoint, {
    method: "POST",
    headers: { Authorization: authorization, Accept: "application/json" },
    body: new URLSearchParams({ To: to, From: settings.from, Body: body }),
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
}
