import { ipcMain, dialog, shell } from "electron";
import { getPrisma } from "../db/client.js";
import { copyVideoToProject, getProjectDir } from "../services/storage.js";
import { getVideoDuration } from "../services/ffmpeg.js";
import { findInstalledChromiumExecutable } from "../services/chrome-executable.js";
import path from "path";
import fs from "fs";
import {
  buildCaptionsPayloadFromDb,
  saveCaptionsFile,
} from "../services/captions.js";

async function syncProjectCaptionsFile(db, projectId) {
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project?.captionsPath) return;
  const rows = await db.caption.findMany({
    where: { projectId },
    orderBy: { segmentIndex: "asc" },
  });
  const persistedProject = await db.project.findUnique({
    where: { id: projectId },
  });
  const sourceProject = persistedProject ?? project;
  const payload = buildCaptionsPayloadFromDb(sourceProject, rows);
  saveCaptionsFile(project.captionsPath, payload);
  if (sourceProject?.captionLanguage !== payload.language) {
    await db.project.update({
      where: { id: projectId },
      data: { captionLanguage: payload.language },
    });
  }
}

export function registerProjectHandlers(mainWindow) {
  ipcMain.handle("projects:getAll", async () => {
    const db = getPrisma();
    return db.project.findMany({ orderBy: { createdAt: "desc" } });
  });

  ipcMain.handle("projects:getOne", async (_, id) => {
    const db = getPrisma();
    return db.project.findUnique({ where: { id } });
  });

  ipcMain.handle("projects:create", async (_, { name, videoPath }) => {
    const db = getPrisma();
    const project = await db.project.create({
      data: { name, videoPath, status: "idle" },
    });

    const destPath = await copyVideoToProject(project.id, videoPath);
    const duration = await getVideoDuration(destPath).catch(() => 0);

    return db.project.update({
      where: { id: project.id },
      data: { videoPath: destPath, duration },
    });
  });

  ipcMain.handle("projects:delete", async (_, id) => {
    const db = getPrisma();
    const project = await db.project.findUnique({ where: { id } });
    if (project) {
      const dir = getProjectDir(id);
      fs.rmSync(dir, { recursive: true, force: true });
    }
    return db.project.delete({ where: { id } });
  });

  ipcMain.handle("projects:getCaptions", async (_, id) => {
    const db = getPrisma();
    const project = await db.project.findUnique({ where: { id } });
    const captions = await db.caption.findMany({
      where: { projectId: id },
      orderBy: { segmentIndex: "asc" },
    });
    let language = project?.captionLanguage ?? "en";
    if (project?.captionsPath && fs.existsSync(project.captionsPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(project.captionsPath, "utf-8"));
        language = data.language ?? language;
      } catch {
        /* keep default */
      }
    }
    return { captions, language };
  });

  ipcMain.handle("projects:setCaptionLanguage", async (_, id, language) => {
    const db = getPrisma();
    const normalizedLanguage = String(language || "en")
      .trim()
      .toLowerCase()
      .split(/[-_]/)[0];
    const project = await db.project.update({
      where: { id },
      data: { captionLanguage: normalizedLanguage },
    });

    if (project?.captionsPath && fs.existsSync(project.captionsPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(project.captionsPath, "utf-8"));
        saveCaptionsFile(project.captionsPath, {
          ...data,
          language: normalizedLanguage,
        });
      } catch {
        /* keep existing file untouched when malformed */
      }
    }

    return { language: normalizedLanguage };
  });

  ipcMain.handle("projects:updateCaption", async (_, id, data) => {
    const db = getPrisma();
    const updated = await db.caption.update({ where: { id }, data });
    await syncProjectCaptionsFile(db, updated.projectId);
    return updated;
  });

  ipcMain.handle("projects:createCaption", async (_, projectId, options) => {
    const db = getPrisma();
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) return null;

    const atTime = Number(options?.atTime) || 0;
    const duration = Math.max(0.4, Number(options?.duration) || 1.5);
    const videoDur = project.duration ?? 0;
    const endCap = videoDur > 0 ? videoDur : atTime + duration;
    const startTime = Math.max(0, Math.min(atTime, endCap - duration));
    const endTime = Math.min(startTime + duration, endCap);

    const words = [
      {
        word: "New",
        start: startTime,
        end: endTime,
        highlight: false,
        emoji: null,
      },
    ];
    const text = "New";

    const existing = await db.caption.findMany({
      where: { projectId },
      orderBy: { segmentIndex: "asc" },
    });
    let insertIndex = existing.findIndex((r) => r.startTime > startTime);
    if (insertIndex === -1) insertIndex = existing.length;

    const created = await db.$transaction(async (tx) => {
      const toShift = await tx.caption.findMany({
        where: { projectId, segmentIndex: { gte: insertIndex } },
        orderBy: { segmentIndex: "desc" },
      });
      for (const row of toShift) {
        await tx.caption.update({
          where: { id: row.id },
          data: { segmentIndex: row.segmentIndex + 1 },
        });
      }
      return tx.caption.create({
        data: {
          projectId,
          segmentIndex: insertIndex,
          startTime,
          endTime,
          text,
          words: JSON.stringify(words),
        },
      });
    });

    await syncProjectCaptionsFile(db, projectId);
    return created;
  });

  ipcMain.handle("projects:deleteCaption", async (_, captionId) => {
    const db = getPrisma();
    const row = await db.caption.findUnique({ where: { id: captionId } });
    if (!row) return { ok: false };

    const { projectId } = row;
    await db.caption.delete({ where: { id: captionId } });

    const remaining = await db.caption.findMany({
      where: { projectId },
      orderBy: { segmentIndex: "asc" },
    });
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].segmentIndex !== i) {
        await db.caption.update({
          where: { id: remaining[i].id },
          data: { segmentIndex: i },
        });
      }
    }

    await syncProjectCaptionsFile(db, projectId);
    return { ok: true, projectId };
  });

  ipcMain.handle("dialog:video", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Select a video",
      filters: [
        { name: "Videos", extensions: ["mp4", "mov", "avi", "mkv", "webm"] },
      ],
      properties: ["openFile"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("dialog:exportDir", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Select export folder",
      properties: ["openDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("dialog:chromeExecutable", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Select Chromium-based browser (Chrome, Edge, Brave, Chromium)",
      properties:
        process.platform === "darwin"
          ? ["openFile", "treatPackageAsDirectory"]
          : ["openFile"],
      ...(process.platform === "win32"
        ? { filters: [{ name: "Executable", extensions: ["exe"] }] }
        : {}),
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle("settings:get", async () => {
    const db = getPrisma();
    const row = await db.settings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton" },
      update: {},
    });
    return {
      ...row,
      detectedChromePath: findInstalledChromiumExecutable(),
      envBrowserOverride: Boolean(
        process.env.REMOTION_BROWSER_EXECUTABLE?.trim() ||
        process.env.AUTO_CAPTIONS_BROWSER?.trim(),
      ),
    };
  });

  ipcMain.handle("shell:showItemInFolder", async (_, filePath) => {
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle("settings:update", async (_, data) => {
    const db = getPrisma();
    if ("deepgramApiKey" in data) {
      process.env.DEEPGRAM_API_KEY = data.deepgramApiKey?.trim() || "";
    }
    if ("openaiApiKey" in data) {
      process.env.OPENAI_API_KEY = data.openaiApiKey?.trim() || "";
    }
    if ("geminiApiKey" in data) {
      process.env.GEMINI_API_KEY = data.geminiApiKey?.trim() || "";
    }
    const { detectedChromePath: _d, envBrowserOverride: _e, ...persist } = data;
    return db.settings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton", ...persist },
      update: persist,
    });
  });
}
