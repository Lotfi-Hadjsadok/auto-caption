import * as Prisma from "../../../generated/prisma-client/index.js";
import { app } from "electron";
import path from "path";

let prisma;

export function getPrisma() {
  if (!prisma) {
    const dbPath = path.join(app.getPath("userData"), "app.db");
    process.env.DATABASE_URL = `file:${dbPath}`;
    prisma = new Prisma.PrismaClient();
  }
  return prisma;
}

export async function disconnectPrisma() {
  if (prisma) {
    await prisma.$disconnect();
    prisma = null;
  }
}
