import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { app } from "electron";

/**
 * `ffmpeg-static` is a Vite external and is loaded at runtime. Anchoring
 * `require` to `app.getAppPath()` matches packaged layout (`app.asar` or
 * `.asar.unpacked` root with `node_modules/`) — not the bundle file path
 * from `import.meta.url`, which can miss `node_modules` in production.
 */
const requireFfmpegStatic = createRequire(
  path.join(app.getAppPath(), "package.json"),
);

/**
 * electron-packager puts unpacked deps next to app.asar; spawning from inside
 * app.asar fails for native binaries.
 */
function unpackedAsarBinaryPath(filePath) {
  if (!filePath || typeof filePath !== "string") return filePath;
  if (!filePath.includes("app.asar")) return filePath;
  return filePath.replace(/app\.asar(?=[/\\]|$)/g, "app.asar.unpacked");
}

/**
 * Shipped: binary from `extraResources` / Forge `extraResource` → `ffmpeg` under
 * `process.resourcesPath`. Development only: `ffmpeg-static` in node_modules.
 */
function ffmpegStaticPath() {
  try {
    const p = requireFfmpegStatic("ffmpeg-static");
    return typeof p === "string" ? p : null;
  } catch {
    return null;
  }
}

function ffmpegBin() {
  const packagedFallbacks = [];

  if (app.isPackaged) {
    const appPath = app.getAppPath();
    const appUnpackedRoot = appPath.includes("app.asar")
      ? appPath.replace(/app\.asar(?=[/\\]|$)/g, "app.asar.unpacked")
      : appPath;

    packagedFallbacks.push(
      path.join(
        process.resourcesPath,
        "app.asar.unpacked",
        "node_modules",
        "ffmpeg-static",
        "ffmpeg",
      ),
      path.join(
        process.resourcesPath,
        "app.asar.unpacked",
        "node_modules",
        "ffmpeg-static",
        "ffmpeg.exe",
      ),
      path.join(appUnpackedRoot, "node_modules", "ffmpeg-static", "ffmpeg"),
      path.join(appUnpackedRoot, "node_modules", "ffmpeg-static", "ffmpeg.exe"),
    );

    const candidates = [
      path.join(process.resourcesPath, "ffmpeg"),
      path.join(process.resourcesPath, "ffmpeg.exe"),
      ...packagedFallbacks,
    ];
    for (const p of candidates) {
      if (existsSync(p)) return p;
    }
  }

  const staticPath = unpackedAsarBinaryPath(ffmpegStaticPath());
  if (staticPath && existsSync(staticPath)) return staticPath;

  const devHint =
    app.isPackaged === true
      ? "Reinstall the application, or contact support if the problem continues."
      : "Run npm install in the project folder to install bundled ffmpeg.";
  throw new Error(`Video engine (ffmpeg) not found. ${devHint}`);
}

/**
 * stderr + stdout from `ffmpeg -i` (metadata can appear on either stream on some builds).
 * `ffmpeg-static` ships ffmpeg without ffprobe; this avoids ffprobe entirely.
 */
function ffmpegInspectOutput(videoPath) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin(), ["-hide_banner", "-i", videoPath], {
      windowsHide: true,
    });
    let stderr = "";
    let stdout = "";
    proc.stderr.setEncoding("utf8");
    proc.stdout.setEncoding("utf8");
    proc.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    proc.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    proc.on("error", reject);
    proc.on("close", () => {
      resolve(`${stderr}\n${stdout}`);
    });
  });
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin(), args, { windowsHide: true });
    let err = "";
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk) => {
      err += chunk;
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            err.trim() || `ffmpeg exited with code ${code ?? "unknown"}`,
          ),
        );
    });
  });
}

export function extractAudio(videoPath, outputPath) {
  return runFfmpeg([
    "-y",
    "-i",
    videoPath,
    "-vn",
    "-ac",
    "1",
    "-ar",
    "16000",
    "-acodec",
    "pcm_s16le",
    "-f",
    "wav",
    outputPath,
  ]);
}

export async function getVideoDuration(videoPath) {
  const text = await ffmpegInspectOutput(videoPath);
  const m = text.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  if (!m) throw new Error("Could not read video duration");
  const hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  const seconds = parseFloat(m[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

/** True if a video stream is HEVC / H.265 (common on iPhone; frame extraction can stutter). */
export function inspectTextUsesHevcVideo(text) {
  return /\bVideo:\s+(hevc|h265)\b/i.test(text);
}

export async function isHevcVideoFile(videoPath) {
  const text = await ffmpegInspectOutput(videoPath);
  return inspectTextUsesHevcVideo(text);
}

/**
 * Decode HEVC (incl. 10‑bit / wide gamut) to H.264 yuv420p so Remotion’s
 * OffthreadVideo compositor gets a seek‑friendly stream.
 */
export function transcodeHevcToH264ForRemotion(inputPath, outputPath) {
  return runFfmpeg([
    "-y",
    "-i",
    inputPath,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0?",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    outputPath,
  ]);
}

export async function getVideoMetadata(videoPath) {
  const text = await ffmpegInspectOutput(videoPath);

  const durationMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  const duration = durationMatch
    ? parseInt(durationMatch[1], 10) * 3600 +
      parseInt(durationMatch[2], 10) * 60 +
      parseFloat(durationMatch[3])
    : 0;

  // Match resolution like "1920x1080" or "1080x1920" from the Video stream line
  const videoLine = text.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  const videoWidth = videoLine ? parseInt(videoLine[1], 10) : 1080;
  const videoHeight = videoLine ? parseInt(videoLine[2], 10) : 1920;

  // Match fps — prefer the explicit "X fps" annotation
  const fpsMatch = text.match(/(\d+(?:\.\d+)?)\s+fps/);
  const sourceFps = fpsMatch ? parseFloat(fpsMatch[1]) : 30;
  // Smart default: use 60fps if source is high-frame-rate, 30fps otherwise
  const recommendedFps = sourceFps >= 50 ? 60 : 30;

  return { duration, videoWidth, videoHeight, sourceFps, recommendedFps };
}

export function extractThumbnail(videoPath, outputPath) {
  const folder = path.dirname(outputPath);
  const filename = path.basename(outputPath);
  return runFfmpeg([
    "-y",
    "-ss",
    "1",
    "-i",
    videoPath,
    "-vframes",
    "1",
    "-vf",
    "scale=640:-1",
    path.join(folder, filename),
  ]);
}
