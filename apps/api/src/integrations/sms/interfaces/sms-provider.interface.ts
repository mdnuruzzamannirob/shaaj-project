export type SmsSubmission =
  | { outcome: "submitted"; reference: string; providerStatus: string }
  | { outcome: "failed" | "review" | "retry" };

export type SmsProvider = {
  submit(to: string, body: string): Promise<SmsSubmission>;
};
