import { createHttpDependencies } from "./bootstrap/dependencies.ts";
import { installHttpShutdown } from "./bootstrap/shutdown.setup.ts";
import { logger } from "./config/logger.config.ts";

const { app, prisma } = createHttpDependencies(process.env);
const port = Number(process.env.PORT ?? 4000);
const server = app.listen(port, () => {
  logger.info({ port }, "API listening");
});

installHttpShutdown(server, prisma);
