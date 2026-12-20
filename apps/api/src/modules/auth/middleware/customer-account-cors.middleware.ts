import type { RequestHandler } from "express";
import type { SessionConfig } from "../../../config/jwt.config.ts";

const denied = { error: { code: "ACCESS_DENIED", message: "Access denied" } };

export function customerAccountCors(session?: SessionConfig): RequestHandler {
  return (request, response, next) => {
    response.vary("Origin");
    const origin = request.get("origin");
    if (!origin && request.method !== "OPTIONS") {
      next();
      return;
    }
    if (!origin || session?.origins.get(origin) !== "CUSTOMER") {
      response.status(403).json(denied);
      return;
    }
    response.set("Access-Control-Allow-Origin", origin);
    response.set("Access-Control-Allow-Credentials", "true");
    if (request.method === "OPTIONS") {
      if (request.get("Access-Control-Request-Method") !== "POST") {
        response.status(403).json(denied);
        return;
      }
      response.set("Access-Control-Allow-Methods", "POST");
      response.set("Access-Control-Allow-Headers", "Content-Type");
      response.sendStatus(204);
      return;
    }
    next();
  };
}
