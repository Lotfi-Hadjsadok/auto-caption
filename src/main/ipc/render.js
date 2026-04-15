import { ipcMain } from "electron";
import { getPrisma } from "../db/client.js";
import { renderFilePath } from "../services/storage.js";
import { renderVideo } from "../services/renderer.js";
import { resolveRenderBrowserExecutable } from "../services/chrome-executable.js";
import { buildCaptionsPayloadFromDb } from "../services/captions.js";
import { renderQueue } from "../jobs/queue.js";
import {
  getVideoDimensions,
  scaleDimensionsPreservingAspect,
} from "../services/ffmpeg.js";
import fs from "fs";
import path from "path";

const RATIO_DIMENSIONS = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "4:3": { width: 1440, height: 1080 },
};

function cloneCustomStylesForRender(raw) {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  try {
    return JSON.parse(JSON.stringify(raw));
  } catch {
    return null;
  }
}

export function registerRenderHandlers(mainWindow) {
  const sendJobProgress = (payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("job:progress", payload);
    }
  };

  const sendRenderLog = (payload) => {
    const { message } = payload;
    console.log(`[render] ${message}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("job:render-log", payload);
    }
  };

  ipcMain.handle(
    "render:start",
    async (_, projectId, style, ratio = "source", customStyles = null) => {
      const db = getPrisma();

      const project = await db.project.findUnique({ where: { id: projectId } });
      if (!project || !project.captionsPath) {
        throw new Error("Project not ready for rendering");
      }

      let outputWidth;
      let outputHeight;
      if (ratio === "source") {
        const { width: sw, height: sh } = await getVideoDimensions(
          project.videoPath,
        );
        const scaled = scaleDimensionsPreservingAspect(sw, sh, 1920);
        outputWidth = scaled.width;
        outputHeight = scaled.height;
      } else {
        const dims = RATIO_DIMENSIONS[ratio] ?? RATIO_DIMENSIONS["9:16"];
        outputWidth = dims.width;
        outputHeight = dims.height;
      }

      const render = await db.render.create({
        data: { projectId, style, ratio, status: "pending" },
      });

      renderQueue
        .enqueue(render.id, async () => {
          let cancelJob = () => {};
          renderQueue.registerCancel(render.id, () => cancelJob());

          const { makeCancelSignal, isUserCancelledRender } =
            await import("@remotion/renderer");
          const { cancelSignal, cancel: remotionCancel } = makeCancelSignal();
          let aborted = false;
          cancelJob = () => {
            aborted = true;
            remotionCancel();
          };
          const throwIfCancelled = () => {
            if (aborted) {
              throw new Error("Job cancelled");
            }
          };

          const outputPath = renderFilePath(projectId, render.id);

          try {
            await db.render.update({
              where: { id: render.id },
              data: { status: "rendering", startedAt: new Date() },
            });
            await db.project.update({
              where: { id: projectId },
              data: { status: "rendering" },
            });

            const captionRows = await db.caption.findMany({
              where: { projectId },
              orderBy: { segmentIndex: "asc" },
            });
            const projectForCaptions =
              (await db.project.findUnique({ where: { id: projectId } })) ??
              project;
            const captions = buildCaptionsPayloadFromDb(
              projectForCaptions,
              captionRows,
            );

            const settingsRow = await db.settings.findUnique({
              where: { id: "singleton" },
            });
            const { executable: browserExecutable, label: browserLabel } =
              resolveRenderBrowserExecutable(settingsRow ?? {});

            await renderVideo({
              videoPath: project.videoPath,
              captions,
              style,
              customStyles: cloneCustomStylesForRender(customStyles),
              outputWidth,
              outputHeight,
              outputPath,
              browserExecutable,
              browserLabel,
              cancelSignal,
              throwIfCancelled,
              onLog: (message) => {
                sendRenderLog({
                  projectId,
                  renderId: render.id,
                  message,
                  at: Date.now(),
                });
              },
              onProgress: (progress, meta) => {
                sendJobProgress({
                  projectId,
                  renderId: render.id,
                  stage: "rendering",
                  progress,
                  phase: meta?.phase,
                });
                db.render
                  .update({ where: { id: render.id }, data: { progress } })
                  .catch(() => null);
              },
            });

            await db.render.update({
              where: { id: render.id },
              data: {
                status: "done",
                outputPath,
                progress: 100,
                completedAt: new Date(),
              },
            });
            await db.project.update({
              where: { id: projectId },
              data: { status: "done" },
            });

            sendJobProgress({
              projectId,
              renderId: render.id,
              stage: "done",
              progress: 100,
              outputPath,
            });
          } catch (err) {
            const userCancel =
              aborted ||
              isUserCancelledRender(err) ||
              err?.message === "Job cancelled";

            if (userCancel) {
              await fs.promises.unlink(outputPath).catch(() => null);
              await db.render.update({
                where: { id: render.id },
                data: { status: "failed", errorMessage: "Cancelled" },
              });
              await db.project.update({
                where: { id: projectId },
                data: { status: "ready", errorMessage: null },
              });
              sendJobProgress({
                projectId,
                renderId: render.id,
                stage: "cancelled",
              });
              return;
            }

            console.error("Render job failed:", err);
            await db.render.update({
              where: { id: render.id },
              data: { status: "failed", errorMessage: err.message },
            });
            await db.project.update({
              where: { id: projectId },
              data: { status: "failed", errorMessage: err.message },
            });
            sendJobProgress({
              projectId,
              renderId: render.id,
              stage: "failed",
              detail: err.message,
            });
          } finally {
            renderQueue.unregisterCancel(render.id);
          }
        })
        .catch((err) => {
          if (err?.message !== "Job cancelled") {
            console.error("Render queue:", err);
          }
        });

      return render;
    },
  );

  ipcMain.handle("render:cancel", async (_, renderId) => {
    const db = getPrisma();
    const row = await db.render.findUnique({ where: { id: renderId } });
    renderQueue.cancel(renderId);
    if (row?.status === "rendering") {
      await db.project.update({
        where: { id: row.projectId },
        data: { status: "ready", errorMessage: null },
      });
    }
    return db.render.update({
      where: { id: renderId },
      data: { status: "failed", errorMessage: "Cancelled" },
    });
  });

  ipcMain.handle("render:getAll", async (_, projectId) => {
    const db = getPrisma();
    return db.render.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });
  });

  ipcMain.handle("render:export", async (_, renderId, destDir) => {
    const db = getPrisma();
    const render = await db.render.findUnique({ where: { id: renderId } });
    if (!render?.outputPath) throw new Error("Render output not found");

    const filename = `auto-captions-${render.style}-${Date.now()}.mp4`;
    const dest = path.join(destDir, filename);
    await fs.promises.copyFile(render.outputPath, dest);
    return dest;
  });
}
