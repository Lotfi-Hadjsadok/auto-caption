import { ipcMain, dialog, app } from "electron";
import os from "os";
import { getPrisma } from "../db/client.js";
import { buildCaptionsPayloadFromDb } from "../services/captions.js";
import { getVideoMetadata } from "../services/ffmpeg.js";
import { getMainWindow } from "../window-state.js";
import fs from "fs";
import path from "path";

/**
 * `@remotion/bundler` loads `esbuild`, which captures `process.cwd()` once as
 * the child `cwd`. Packaged apps can start with a non-directory cwd → spawn
 * ENOTDIR. Load Remotion only after `chdir` to a real folder (and unpack
 * esbuild in forge / electron-builder `asarUnpack`).
 */
let remotionRendererPromise;
async function loadRemotionRenderer() {
  if (!remotionRendererPromise) {
    remotionRendererPromise = (async () => {
      if (app.isPackaged) {
        for (const dir of [app.getPath("userData"), os.tmpdir()]) {
          try {
            if (dir && fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
              process.chdir(dir);
              break;
            }
          } catch {
            /* try next */
          }
        }
      }
      return import("../services/renderer.js");
    })();
  }
  return remotionRendererPromise;
}

function finitePositive(n, fallback) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : fallback;
}

const RENDER_CHANNELS = [
  "render:getVideoMetadata",
  "render:selectOutputDir",
  "render:start",
  "render:cancel",
  "render:getLatest",
];

function sendRenderEvent(event, data) {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(event, data);
  }
}

/** Stage copy — numeric percent is sent separately so the bar and label stay aligned. */
function renderStageLabel(stitchStage) {
  if (stitchStage === "encoding") {
    return "Encoding video…";
  }
  if (stitchStage === "muxing") {
    return "Muxing…";
  }
  return "Rendering frames…";
}

function clampProgress01(progress, rendered, total) {
  const r =
    typeof rendered === "number" && Number.isFinite(rendered) && rendered >= 0
      ? rendered
      : 0;
  const t =
    typeof total === "number" && Number.isFinite(total) && total > 0
      ? total
      : 0;
  let safe =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.max(0, Math.min(1, progress))
      : t > 0
        ? r / t
        : 0;
  if (!Number.isFinite(safe)) {
    safe = 0;
  }
  return safe;
}

export function registerRenderHandlers() {
  for (const ch of RENDER_CHANNELS) {
    try {
      ipcMain.removeHandler(ch);
    } catch {
      /* ignore */
    }
  }

  /** Returns source FPS and recommended export FPS for a project's video. */
  ipcMain.handle("render:getVideoMetadata", async (_, projectId) => {
    const db = getPrisma();
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project?.videoPath)
      return {
        sourceFps: 30,
        recommendedFps: 30,
        videoWidth: 1080,
        videoHeight: 1920,
      };
    try {
      return await getVideoMetadata(project.videoPath);
    } catch {
      return {
        sourceFps: 30,
        recommendedFps: 30,
        videoWidth: 1080,
        videoHeight: 1920,
      };
    }
  });

  /** Opens a folder-picker dialog for the export destination. */
  ipcMain.handle("render:selectOutputDir", async () => {
    const result = await dialog.showOpenDialog(getMainWindow() ?? undefined, {
      title: "Select output folder",
      properties: ["openDirectory", "createDirectory"],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  /** Starts a render job and streams progress back via push events. */
  ipcMain.handle(
    "render:start",
    async (
      _,
      projectId,
      {
        fps,
        selectedStyle,
        customStyles,
        language,
        captionPosition,
        videoWidth: editorVideoWidth,
        videoHeight: editorVideoHeight,
      },
    ) => {
      const db = getPrisma();

      const project = await db.project.findUnique({ where: { id: projectId } });
      if (!project) throw new Error("Project not found");

      const captionRows = await db.caption.findMany({
        where: { projectId },
        orderBy: { segmentIndex: "asc" },
      });
      const payload = buildCaptionsPayloadFromDb(project, captionRows);
      const captions = payload.segments;

      const settings = await db.settings.upsert({
        where: { id: "singleton" },
        create: { id: "singleton" },
        update: {},
      });
      const browserExecutable = settings.chromeExecutablePath || undefined;

      let metadata = { videoWidth: 1080, videoHeight: 1920, duration: 0 };
      try {
        metadata = await getVideoMetadata(project.videoPath);
      } catch {
        /* use defaults */
      }

      const fromEditorW =
        typeof editorVideoWidth === "number" &&
        Number.isFinite(editorVideoWidth) &&
        editorVideoWidth > 0;
      const fromEditorH =
        typeof editorVideoHeight === "number" &&
        Number.isFinite(editorVideoHeight) &&
        editorVideoHeight > 0;
      const useEditorDimensions = fromEditorW && fromEditorH;
      const finalVideoWidth = useEditorDimensions
        ? Math.floor(editorVideoWidth)
        : finitePositive(metadata.videoWidth, 1080);
      const finalVideoHeight = useEditorDimensions
        ? Math.floor(editorVideoHeight)
        : finitePositive(metadata.videoHeight, 1920);

      const captionMaxEnd = captions.reduce(
        (m, c) => Math.max(m, c.end ?? c.endTime ?? 0),
        0,
      );
      const rawDuration = project.duration ?? payload.duration ?? captionMaxEnd;
      const parsedRaw =
        typeof rawDuration === "number" && Number.isFinite(rawDuration)
          ? rawDuration
          : Number(rawDuration);
      const rawPositive =
        Number.isFinite(parsedRaw) && parsedRaw > 0 ? parsedRaw : 0;

      const fileDuration =
        typeof metadata.duration === "number" &&
        Number.isFinite(metadata.duration) &&
        metadata.duration > 0
          ? metadata.duration
          : 0;

      let videoDuration =
        rawPositive > 0 ? rawPositive : fileDuration > 0 ? fileDuration : 60;

      if (fileDuration > 0) {
        videoDuration = Math.min(videoDuration, fileDuration);
      }

      const render = await db.render.create({
        data: {
          projectId,
          status: "pending",
          style: selectedStyle ?? "tiktok",
          progress: 0,
          startedAt: new Date(),
        },
      });

      const renderId = render.id;

      // Defer the whole render a macrotask so the IPC `return { renderId }`
      // resolves and the renderer stores `currentRenderIdRef.current = renderId`
      // *before* the first `render:progress` event fires (otherwise the very
      // first event is dropped and the bar sits at 0%).
      setTimeout(async () => {
        try {
          await db.render.update({
            where: { id: renderId },
            data: { status: "rendering" },
          });
          sendRenderEvent("render:progress", {
            renderId,
            progress: 0,
            percent: 0,
            stage: "bundling",
            indeterminate: true,
            label: "Preparing export…",
          });

          const { startRender } = await loadRemotionRenderer();
          const outputPath = await startRender({
            renderId,
            projectId,
            videoPath: project.videoPath,
            captions,
            customStyles: customStyles ?? {},
            selectedStyle: selectedStyle ?? "tiktok",
            language: language ?? "en",
            captionPosition: captionPosition ?? { x: 50, y: 85 },
            fps: finitePositive(fps, 30),
            videoWidth: finalVideoWidth,
            videoHeight: finalVideoHeight,
            videoDuration,
            browserExecutable,
            onBundleProgress: (info) => {
              const raw =
                typeof info === "string" ? { label: info } : (info ?? {});
              const rawPct =
                typeof raw.percent === "number" && Number.isFinite(raw.percent)
                  ? Math.max(0, Math.min(100, raw.percent))
                  : null;
              const indeterminate =
                raw.indeterminate === true || rawPct === null;
              sendRenderEvent("render:progress", {
                renderId,
                progress: rawPct === null ? 0 : rawPct / 100,
                percent: rawPct === null ? 0 : Math.round(rawPct),
                stage: "bundling",
                indeterminate,
                label: raw.label ?? "Preparing export…",
              });
            },
            onProgress: (progress, rendered, total, stitchStage) => {
              const safe = clampProgress01(progress, rendered, total);
              const rounded = Math.round(safe * 100);
              const percent = Number.isFinite(rounded)
                ? Math.min(100, Math.max(0, rounded))
                : 0;
              db.render
                .update({ where: { id: renderId }, data: { progress: safe } })
                .catch(() => {});
              sendRenderEvent("render:progress", {
                renderId,
                progress: safe,
                percent,
                stage: "rendering",
                indeterminate: false,
                renderedFrames: rendered,
                totalFrames: total,
                stitchStage: stitchStage ?? null,
                label: renderStageLabel(stitchStage),
              });
            },
          });

          const stats = fs.statSync(outputPath);
          await db.render.update({
            where: { id: renderId },
            data: {
              status: "done",
              progress: 1,
              outputPath,
              completedAt: new Date(),
            },
          });
          await db.project.update({
            where: { id: projectId },
            data: { status: "done" },
          });
          sendRenderEvent("render:done", {
            renderId,
            outputPath,
            fileSize: stats.size,
          });
        } catch (err) {
          const isCancelled =
            err?.message?.includes("cancelled") ||
            err?.message?.includes("aborted");
          await db.render
            .update({
              where: { id: renderId },
              data: {
                status: isCancelled ? "cancelled" : "failed",
                errorMessage: err.message,
              },
            })
            .catch(() => {});
          sendRenderEvent("render:failed", {
            renderId,
            error: err.message,
            cancelled: isCancelled,
          });
        }
      });

      return { renderId };
    },
  );

  /** Cancels an active render. */
  ipcMain.handle("render:cancel", async (_, renderId) => {
    const { cancelRender } = await loadRemotionRenderer();
    cancelRender(renderId);
    const db = getPrisma();
    await db.render
      .update({
        where: { id: renderId },
        data: { status: "cancelled" },
      })
      .catch(() => {});
    return { ok: true };
  });

  /** Returns the latest render for a project. */
  ipcMain.handle("render:getLatest", async (_, projectId) => {
    const db = getPrisma();
    return db.render.findFirst({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });
  });
}
