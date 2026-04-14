import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";

const require = createRequire(import.meta.url);

/**
 * electron-packager puts unpacked deps next to app.asar; spawning from inside
 * app.asar fails for native binaries.
 */
function unpackedAsarBinaryPath(filePath) {
  if (!filePath || typeof filePath !== "string") return filePath;
  if (!filePath.includes("app.asar")) return filePath;
  return filePath.replace(/app\.asar(?=[/\\]|$)/g, "app.asar.unpacked");
}

function ffmpegInstallerPath() {
  try {
    return require("@ffmpeg-installer/ffmpeg").path;
  } catch {
    return null;
  }
}

/** Dev-only: use Homebrew/PATH ffmpeg when bundled binaries misbehave locally */
function devSystemFfmpegPath() {
  if (process.env.DEV_USE_SYSTEM_FFMPEG !== "1") return null;
  if (process.platform !== "darwin") return null;
  const brewCandidates = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"];
  for (const p of brewCandidates) {
    if (existsSync(p)) return p;
  }
  try {
    const fromPath = execFileSync("/usr/bin/which", ["ffmpeg"], {
      encoding: "utf8",
    })
      .trim()
      .split("\n")[0];
    if (fromPath && existsSync(fromPath)) return fromPath;
  } catch {
    // ignore
  }
  return null;
}

/**
 * Shipped app users get ffmpeg from @ffmpeg-installer (per-platform binary in
 * node_modules) or ffmpeg-static as last resort — no manual install.
 */
function ffmpegBin() {
  const fromEnv = process.env.FFMPEG_BIN || process.env.FFMPEG_PATH;
  if (fromEnv) {
    if (!existsSync(fromEnv)) {
      throw new Error(`ffmpeg not found at FFMPEG_BIN/FFMPEG_PATH: ${fromEnv}`);
    }
    return fromEnv;
  }

  const dev = devSystemFfmpegPath();
  if (dev) return dev;

  const installer = unpackedAsarBinaryPath(ffmpegInstallerPath());
  if (installer && existsSync(installer)) return installer;

  const staticPath = unpackedAsarBinaryPath(
    typeof ffmpegStatic === "string" ? ffmpegStatic : null,
  );
  if (staticPath && existsSync(staticPath)) return staticPath;

  throw new Error(
    "ffmpeg binary not found. Run npm install, or set FFMPEG_BIN to a ffmpeg executable.",
  );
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

/**
 * Parse WxH from `ffmpeg -i` output. Avoid matching fourcc hex like 0x31637661.
 */
function parseVideoDimensionsFromFfmpegOutput(text) {
  const lines = text.split("\n");
  for (const line of lines) {
    if (!line.includes("Video:")) continue;
    if (/Video:\s*none/i.test(line)) continue;

    const matches = [...line.matchAll(/\b(\d{3,5})x(\d{3,5})\b/g)];
    for (const m of matches) {
      const idx = m.index ?? 0;
      const beforeWindow = line.slice(Math.max(0, idx - 2), idx);
      if (beforeWindow.endsWith("0x")) continue;

      const width = parseInt(m[1], 10);
      const height = parseInt(m[2], 10);
      if (width < 64 || height < 64 || width > 16384 || height > 16384) {
        continue;
      }
      return { width, height };
    }
  }
  return null;
}

export async function getVideoDimensions(videoPath) {
  const text = await ffmpegInspectOutput(videoPath);
  const parsed = parseVideoDimensionsFromFfmpegOutput(text);
  if (!parsed) {
    throw new Error(
      "Could not read video dimensions (ffmpeg reported no WxH for this file)",
    );
  }
  let w = parsed.width;
  let h = parsed.height;

  const rotateMeta = text.match(/rotate\s*:\s*(-?\d+)/i);
  const rotateDeg = rotateMeta ? parseInt(rotateMeta[1], 10) : 0;
  const displayRotMatch = text.match(
    /rotation of\s+(-?\d+(?:\.\d+)?)\s+degrees/i,
  );
  const displayRotDeg = displayRotMatch
    ? Math.round(parseFloat(displayRotMatch[1]))
    : 0;

  const r = [90, -90, 270, -270].includes(rotateDeg)
    ? rotateDeg
    : [90, -90, 270, -270].includes(displayRotDeg)
      ? displayRotDeg
      : 0;

  if (r !== 0 && w > h) {
    [w, h] = [h, w];
  }

  return { width: w, height: h };
}

export function scaleDimensionsPreservingAspect(width, height, maxLong = 1920) {
  const long = Math.max(width, height);
  const scale = long > maxLong ? maxLong / long : 1;
  let w = Math.round(width * scale);
  let h = Math.round(height * scale);
  if (w % 2) w += 1;
  if (h % 2) h += 1;
  return { width: Math.max(2, w), height: Math.max(2, h) };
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
