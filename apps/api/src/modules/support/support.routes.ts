import express from "express";
import type { SessionConfig } from "../../config/jwt.config.ts";
import type { PrismaClient } from "../../generated/prisma/client.ts";
import { identifyReturnCustomer } from "../returns/returns.controller.ts";
import { createReturnAccessRouter } from "../returns/returns.routes.ts";
import { createSupportController, createTicketConversationController } from "./controllers/support.controller.ts";

export function createSupportRouter(prisma: PrismaClient, config: SessionConfig) {
  const router = createReturnAccessRouter(config, ["/", "/:id", "/:id/messages"]);
  const controller = createSupportController(prisma);
  const customer = identifyReturnCustomer(prisma, config);
  const conversation = createTicketConversationController(prisma, (locals) => ({ customerId: locals.customerId as string }));
  const json = express.json({ limit: "32kb" });
  router.get("/", customer, controller.list);
  router.get("/:id", customer, conversation.detail);
  router.post("/:id/messages", customer, json, conversation.reply);
  router.post("/", customer, json, controller.create);
  return router;
}
