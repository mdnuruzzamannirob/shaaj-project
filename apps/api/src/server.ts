import { createApp } from "./app.ts";
import { createPrismaClient } from "./infrastructure/database/prisma.service.ts";

const databaseUrl = process.env.DATABASE_URL;
const prisma = databaseUrl ? createPrismaClient(databaseUrl) : undefined;
const app = createApp(prisma);
const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.info(`API listening on port ${port}`);
});
