import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: ["req", "res", "err", "error", "headers", "body", "query", "cookies", "authorization"],
    remove: true,
  },
});
