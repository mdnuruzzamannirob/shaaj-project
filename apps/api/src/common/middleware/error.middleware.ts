import type { ErrorRequestHandler } from "express";

export const handleRequestError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  response.set("Cache-Control", "no-store");
  if (
    error?.type === "entity.parse.failed" ||
    error?.type === "entity.too.large" ||
    error?.type === "charset.unsupported" ||
    error?.type === "encoding.unsupported"
  ) {
    response.status(400).json({ error: { code: "INVALID_INPUT", message: "Check request fields" } });
    return;
  }

  response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Request could not be completed" } });
};
