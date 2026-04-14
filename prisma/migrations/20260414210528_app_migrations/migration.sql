-- AlterTable
ALTER TABLE "Project" ADD COLUMN "captionLanguage" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Render" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "style" TEXT NOT NULL,
    "ratio" TEXT NOT NULL DEFAULT 'source',
    "outputPath" TEXT,
    "progress" REAL NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Render_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Render" ("completedAt", "createdAt", "errorMessage", "id", "outputPath", "progress", "projectId", "startedAt", "status", "style") SELECT "completedAt", "createdAt", "errorMessage", "id", "outputPath", "progress", "projectId", "startedAt", "status", "style" FROM "Render";
DROP TABLE "Render";
ALTER TABLE "new_Render" RENAME TO "Render";
CREATE TABLE "new_Settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "deepgramApiKey" TEXT,
    "openaiApiKey" TEXT,
    "geminiApiKey" TEXT,
    "defaultStyle" TEXT NOT NULL DEFAULT 'tiktok',
    "defaultCaptionLanguage" TEXT,
    "defaultTranscriptionModel" TEXT,
    "outputDir" TEXT,
    "maxConcurrentRenders" INTEGER NOT NULL DEFAULT 1,
    "useSystemChromeForRender" BOOLEAN NOT NULL DEFAULT false,
    "chromeExecutablePath" TEXT
);
INSERT INTO "new_Settings" ("deepgramApiKey", "defaultStyle", "id", "maxConcurrentRenders", "outputDir") SELECT "deepgramApiKey", "defaultStyle", "id", "maxConcurrentRenders", "outputDir" FROM "Settings";
DROP TABLE "Settings";
ALTER TABLE "new_Settings" RENAME TO "Settings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
