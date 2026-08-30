import { config } from "dotenv";
import { join, resolve } from "path";
// When running from backend, process.cwd() is backend, so we need to correctly resolve the .env file.
config({ path: resolve(process.cwd(), ".env") });
// Fallback if running from root
config({ path: resolve(process.cwd(), "backend", ".env") });

import { defineConfig, env } from "@prisma/config";

export default defineConfig({
  schema: "backend/prisma/schema.prisma",
  migrations: {
    path: "backend/prisma/migrations",
    seed: "npx tsx backend/prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});