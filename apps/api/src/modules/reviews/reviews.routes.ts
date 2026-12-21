import express from "express";
import { publicReadCors } from "../../bootstrap/cors.setup.ts";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createReviewsController } from "./reviews.controller.ts";

export function createReviewsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/", "/:id"], "POST, PATCH");
  const controller = createReviewsController(prisma);
  const customer = identifyReturnCustomer(prisma, config);
  const json = express.json({ limit: "16kb" });
  router.post("/", customer, json, controller.create);
  router.patch("/:id", customer, json, controller.edit);
  return router;
}

export function createOwnReviewsRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/"], "GET");
  router.get("/", identifyReturnCustomer(prisma, config), createReviewsController(prisma).own);
  return router;
}


export function createPublicReviewsRouter(prisma: PrismaClient, config?: SessionConfig) {
  const router = express.Router();
  const browser = publicReadCors(config);
  router.get("/", browser, createReviewsController(prisma).browse);
  router.options("/", (request, response, next) => {
    if (["GET", "HEAD"].includes(request.get("Access-Control-Request-Method") ?? "")) browser(request, response, next);
    else next();
  });
  return router;
}
