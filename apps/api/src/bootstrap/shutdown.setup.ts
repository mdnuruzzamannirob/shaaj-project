import type { Server } from "node:http";
import { logger } from "../config/logger.config.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";

export function installHttpShutdown(server: Server, prisma?: PrismaClient) {
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    server.close(async (error) => {
      try {
        await prisma?.$disconnect();
        if (error) throw error;
      } catch {
        logger.error("API shutdown failed");
        process.exitCode = 1;
      }
    });
  }

  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
