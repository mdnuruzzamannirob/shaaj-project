import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

export const requestId: RequestHandler = (_request, response, next) => {
  const id = randomUUID();
  response.locals.requestId = id;
  response.set("X-Request-Id", id);
  response.append("Access-Control-Expose-Headers", "X-Request-Id");
  next();
};
