import type { RequestHandler } from "express";

export const notFound: RequestHandler = (_request, response) => {
  response.set("Cache-Control", "no-store");
  response.status(404).json({ error: { code: "NOT_FOUND", message: "Record unavailable" } });
};
