import { app } from "electron";
import path from "path";
import { getPrisma } from "./client.js";

export async function runMigrations() {
  const dbPath = path.join(app.getPath("userData"), "app.db");
  process.env.DATABASE_URL = `file:${dbPath}`;

  const db = getPrisma();

  // Create tables manually using raw SQL — avoids shelling out to prisma CLI.
  // Prisma's $executeRawUnsafe is safe here since we control the SQL.
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Project" (
      "id"            TEXT NOT NULL PRIMARY KEY,
      "name"          TEXT NOT NULL,
      "status"        TEXT NOT NULL DEFAULT 'idle',
      "videoPath"     TEXT NOT NULL,
      "audioPath"     TEXT,
      "captionsPath"  TEXT,
      "captionLanguage" TEXT,
      "duration"      REAL,
      "thumbnailPath" TEXT,
      "errorMessage"  TEXT,
      "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Caption" (
      "id"           TEXT NOT NULL PRIMARY KEY,
      "projectId"    TEXT NOT NULL,
      "segmentIndex" INTEGER NOT NULL,
      "startTime"    REAL NOT NULL,
      "endTime"      REAL NOT NULL,
      "text"         TEXT NOT NULL,
      "words"        TEXT NOT NULL,
      "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Caption_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Render" (
      "id"           TEXT NOT NULL PRIMARY KEY,
      "projectId"    TEXT NOT NULL,
      "status"       TEXT NOT NULL DEFAULT 'pending',
      "style"        TEXT NOT NULL,
      "ratio"        TEXT NOT NULL DEFAULT 'source',
      "outputPath"   TEXT,
      "progress"     REAL NOT NULL DEFAULT 0,
      "errorMessage" TEXT,
      "startedAt"    DATETIME,
      "completedAt"  DATETIME,
      "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "Render_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    )
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Settings" (
      "id"                       TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
      "deepgramApiKey"           TEXT,
      "openaiApiKey"             TEXT,
      "defaultStyle"             TEXT NOT NULL DEFAULT 'tiktok',
      "outputDir"                TEXT,
      "maxConcurrentRenders"     INTEGER NOT NULL DEFAULT 1,
      "useSystemChromeForRender" BOOLEAN NOT NULL DEFAULT 0,
      "chromeExecutablePath"     TEXT
    )
  `);

  await ensureSettingsColumns(db);
  await ensureRenderColumns(db);
  await ensureProjectColumns(db);
}

async function ensureRenderColumns(db) {
  const rows = await db.$queryRawUnsafe(`PRAGMA table_info("Render")`);
  const names = new Set(rows.map((r) => r.name));
  if (!names.has("ratio")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Render" ADD COLUMN "ratio" TEXT NOT NULL DEFAULT 'source'`,
    );
  }
}

async function ensureSettingsColumns(db) {
  const rows = await db.$queryRawUnsafe(`PRAGMA table_info("Settings")`);
  const names = new Set(rows.map((r) => r.name));
  if (!names.has("useSystemChromeForRender")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "useSystemChromeForRender" BOOLEAN NOT NULL DEFAULT 0`,
    );
  }
  if (!names.has("chromeExecutablePath")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "chromeExecutablePath" TEXT`,
    );
  }
  if (!names.has("geminiApiKey")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "geminiApiKey" TEXT`,
    );
  }
  if (!names.has("openaiApiKey")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "openaiApiKey" TEXT`,
    );
  }
  if (names.has("openaiApiKey") && !names.has("deepgramApiKey")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "deepgramApiKey" TEXT`,
    );
    await db.$executeRawUnsafe(
      `UPDATE "Settings" SET "deepgramApiKey" = "openaiApiKey" WHERE "deepgramApiKey" IS NULL`,
    );
  }
  if (!names.has("defaultCaptionLanguage")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "defaultCaptionLanguage" TEXT`,
    );
  }
  if (!names.has("defaultTranscriptionModel")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Settings" ADD COLUMN "defaultTranscriptionModel" TEXT`,
    );
  }
}

async function ensureProjectColumns(db) {
  const rows = await db.$queryRawUnsafe(`PRAGMA table_info("Project")`);
  const names = new Set(rows.map((row) => row.name));
  if (!names.has("captionLanguage")) {
    await db.$executeRawUnsafe(
      `ALTER TABLE "Project" ADD COLUMN "captionLanguage" TEXT`,
    );
  }
}
