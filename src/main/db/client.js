import * as Prisma from "../../../generated/prisma-client/index.js";
import { app } from "electron";
import path from "path";

let prisma;

function databaseUrl() {
  const dbPath = path.join(app.getPath("userData"), "app.db");
  return `file:${dbPath}`;
}

export function getPrisma() {
  if (!prisma) {
    prisma = new Prisma.PrismaClient({
      datasources: {
        db: {
          url: databaseUrl(),
        },
      },
    });
  }
  return prisma;
}

export async function disconnectPrisma() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}
