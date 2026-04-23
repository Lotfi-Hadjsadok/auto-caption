import path from "path";
import fs from "fs";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { app } from "electron";
import { bundle } from "@remotion/bundler";
import {
  renderMedia,
  selectComposition,
  ensureBrowser,
  makeCancelSignal,
} from "@remotion/renderer";
import { getRendersDir } from "./storage.js";
import {
  startVideoHttpServer,
  stopVideoHttpServer,
} from "./video-http-server.js";
import { isHevcVideoFile, transcodeHevcToH264ForRemotion } from "./ffmpeg.js";

/**
 * Webpack (Remotion bundler) calls `process.chdir` to the Remotion root. In
 * packaged apps `app.getAppPath()` is the `app.asar` archive — you cannot
 * `chdir` into it. We use `app.asar.unpacked` for entry + explicit `rootDir`
 * when sources live there (see forge `asar.unpack`). Forge also unpacks the
 * root `package.json` into that folder so Remotion’s cache walk finds a real npm
 * manifest instead of climbing into `…/Contents/…` (ERR_INVALID_PACKAGE_CONFIG /
 * “Invalid package” / bogus module paths).
 */
function appRootForBundling() {
  const p = app.getAppPath();
  if (!p.includes("app.asar") || p.includes("app.asar.unpacked")) return p;
  const unpackedRoot = p.replace(/app\.asar(?=[/\\]|$)/g, "app.asar.unpacked");
  const marker = path.join(unpackedRoot, "remotion", "index.jsx");
  return fs.existsSync(marker) ? unpackedRoot : p;
}

/**
 * Remotion default delayRender timeout is 30s — too low for Google Fonts, HTTP
 * video buffering, or long encodes. See https://remotion.dev/docs/timeout
 */
const REMOTION_DELAY_RENDER_TIMEOUT_MS = 600_000;

/** Cached bundle location — re-used across renders in the same session. */
let cachedBundleLocation = null;

/**
 * Hash all remotion sources so we can detect stale bundles from previous runs
 * (webpack's persistent cache can serve an outdated composition otherwise).
 */
function computeRemotionSourceHash() {
  const root = appRootForBundling();
  const roots = [
    path.join(root, "remotion"),
    path.join(root, "src", "renderer", "components", "captions-preview"),
    path.join(root, "src", "renderer", "lib"),
    path.join(root, "src", "lib"),
  ];
  const hash = crypto.createHash("sha1");
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(p);
      } else if (/\.(jsx?|tsx?|mjs|cjs|css)$/.test(e.name)) {
        hash.update(p);
        hash.update(fs.readFileSync(p));
      }
    }
  };
  for (const r of roots) walk(r);
  return hash.digest("hex");
}

/**
 * @param {(progress:number)=>void} [onBundleWebpackProgress] Webpack bundling
 *   progress in [0,100]. Only fired when we actually rebuild; returns
 *   immediately with no callback when serving the cached bundle.
 */
async function getBundleLocation(onBundleWebpackProgress) {
  if (app.isPackaged) {
    const prebuiltCandidates = [
      path.join(process.resourcesPath, "remotion-bundle"),
      path.join(appRootForBundling(), "remotion-bundle"),
    ];
    const prebuilt = prebuiltCandidates.find((dir) =>
      fs.existsSync(path.join(dir, "index.html")),
    );
    if (prebuilt) {
      cachedBundleLocation = prebuilt;
      return { location: cachedBundleLocation, rebuilt: false };
    }

    throw new Error(
      "Packaged render bundle missing. Rebuild the app after running `npm run remotion:bundle` (or use `npm run dist:mac`).",
    );
  }

  if (
    cachedBundleLocation &&
    fs.existsSync(path.join(cachedBundleLocation, "index.html"))
  ) {
    return { location: cachedBundleLocation, rebuilt: false };
  }

  const entryPoint = path.join(appRootForBundling(), "remotion", "index.jsx");
  if (!fs.existsSync(entryPoint)) {
    throw new Error(`Remotion entry point not found: ${entryPoint}`);
  }

  const outDir = path.join(
    app.getPath("temp"),
    "auto-captions-remotion-bundle",
  );
  const hashFile = path.join(outDir, ".source-hash");
  const currentHash = computeRemotionSourceHash();

  const existingHash = fs.existsSync(hashFile)
    ? fs.readFileSync(hashFile, "utf8").trim()
    : null;
  const onDiskBundleFresh =
    existingHash === currentHash &&
    fs.existsSync(path.join(outDir, "index.html"));

  if (onDiskBundleFresh) {
    cachedBundleLocation = outDir;
    return { location: cachedBundleLocation, rebuilt: false };
  }

  if (fs.existsSync(outDir)) {
    console.log("[render] bundle stale — clearing outDir and rebuilding");
    fs.rmSync(outDir, { recursive: true, force: true });
  }

  const rootDir = appRootForBundling();
  console.log("[render] bundling composition", { entryPoint, outDir, rootDir });
  cachedBundleLocation = await bundle({
    entryPoint,
    outDir,
    rootDir,
    webpackOverride: (config) => config,
    onProgress: (progress) => {
      if (typeof progress === "number" && Number.isFinite(progress)) {
        onBundleWebpackProgress?.(Math.max(0, Math.min(100, progress)));
      }
    },
  });
  console.log("[render] bundle ready", { location: cachedBundleLocation });

  try {
    fs.writeFileSync(hashFile, currentHash);
  } catch {
    /* non-fatal */
  }

  return { location: cachedBundleLocation, rebuilt: true };
}

/** Invalidate bundle cache (call when composition files change). */
export function invalidateBundleCache() {
  cachedBundleLocation = null;
}

/** Active cancel controllers keyed by renderId. */
const activeCancels = new Map();

export function cancelRender(renderId) {
  const cancel = activeCancels.get(renderId);
  if (cancel) {
    cancel();
    activeCancels.delete(renderId);
  }
}

/**
 * @param {{
 *   renderId: string,
 *   projectId: string,
 *   videoPath: string,
 *   captions: Array,
 *   customStyles: Record<string,unknown>,
 *   selectedStyle: string,
 *   language: string,
 *   captionPosition: {x:number,y:number},
 *   fps: number,
 *   videoWidth: number,
 *   videoHeight: number,
 *   videoDuration: number,
 *   browserExecutable?: string,
 *   onProgress?: (progress:number, rendered:number, total:number, stitchStage?:string|null) => void,
 *   onBundleProgress?: (info:{label:string, percent?:number, indeterminate?:boolean}) => void,
 * }} options
 * @returns {Promise<string>} Output path
 */
function finitePositive(n, fallback) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : fallback;
}

function resolveBrowserExecutable(userProvidedPath) {
  if (typeof userProvidedPath === "string" && fs.existsSync(userProvidedPath)) {
    return userProvidedPath;
  }
  if (!app.isPackaged) {
    return null;
  }
  const macCandidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ];
  for (const p of macCandidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

/**
 * Remotion's `binariesDirectory` option is a *direct* lookup — if set, the
 * renderer expects `ffmpeg`, `ffprobe`, and `remotion` executables to already
 * live there. It does NOT copy them from `@remotion/compositor-*`. Pointing it
 * at `userData` therefore caused `ENOENT: … Application Support/auto-captions/ffprobe`.
 *
 * In development we return `null` so Remotion falls back to
 * `require('@remotion/compositor-<platform>').dir` (the node_modules folder).
 *
 * In a packaged app `require(...).dir` resolves inside `app.asar`, which
 * cannot exec native binaries. We therefore return the matching
 * `app.asar.unpacked/node_modules/@remotion/compositor-<platform>` directory
 * where the binaries have actually been extracted by electron-builder /
 * electron-forge (see `asar.unpack` pattern in `forge.config.js`).
 */
function getRemotionBinariesDirectory() {
  if (!app.isPackaged) return null;

  const platformPkg =
    process.platform === "darwin"
      ? process.arch === "arm64"
        ? "@remotion/compositor-darwin-arm64"
        : "@remotion/compositor-darwin-x64"
      : process.platform === "win32"
        ? "@remotion/compositor-win32-x64-msvc"
        : process.arch === "arm64"
          ? "@remotion/compositor-linux-arm64-gnu"
          : "@remotion/compositor-linux-x64-gnu";

  const appPath = app.getAppPath();
  const unpackedRoot = appPath.includes("app.asar")
    ? appPath.replace(/app\.asar(?=[/\\]|$)/g, "app.asar.unpacked")
    : appPath;

  const candidates = [
    path.join(
      process.resourcesPath,
      "app.asar.unpacked",
      "node_modules",
      ...platformPkg.split("/"),
    ),
    path.join(unpackedRoot, "node_modules", ...platformPkg.split("/")),
  ];

  for (const dir of candidates) {
    const marker =
      process.platform === "win32"
        ? path.join(dir, "ffprobe.exe")
        : path.join(dir, "ffprobe");
    if (fs.existsSync(marker)) {
      return process.platform === "darwin"
        ? ensurePatchedDarwinRemotionBinaries(dir, platformPkg)
        : dir;
    }
  }

  return null;
}

function runInstallNameTool(args) {
  const result = spawnSync("install_name_tool", args, {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(
      `install_name_tool failed (${args.join(" ")}): ${result.stderr || result.stdout || "unknown error"}`,
    );
  }
}

function ensurePatchedDarwinRemotionBinaries(sourceDir, platformPkg) {
  const patchRoot = path.join(
    app.getPath("userData"),
    "remotion-binaries-patched",
    `${process.platform}-${process.arch}`,
  );
  const markerFile = path.join(patchRoot, ".ready");

  const pkgVersion = (() => {
    try {
      const pkgJson = fs.readFileSync(
        path.join(sourceDir, "package.json"),
        "utf8",
      );
      const pkg = JSON.parse(pkgJson);
      return typeof pkg.version === "string" ? pkg.version : "unknown";
    } catch {
      return "unknown";
    }
  })();

  const markerValue = `${platformPkg}@${pkgVersion}`;
  if (fs.existsSync(markerFile)) {
    try {
      if (fs.readFileSync(markerFile, "utf8").trim() === markerValue) {
        return patchRoot;
      }
    } catch {
      /* continue to repatch */
    }
  }

  fs.rmSync(patchRoot, { recursive: true, force: true });
  fs.mkdirSync(patchRoot, { recursive: true });
  fs.cpSync(sourceDir, patchRoot, { recursive: true });

  const dylibs = fs
    .readdirSync(patchRoot)
    .filter((name) => name.endsWith(".dylib"))
    .sort();
  const binaries = ["ffmpeg", "ffprobe", "remotion"];
  const patchTargets = [...binaries, ...dylibs]
    .map((name) => path.join(patchRoot, name))
    .filter((p) => fs.existsSync(p));

  for (const target of patchTargets) {
    for (const lib of dylibs) {
      runInstallNameTool(["-change", lib, `@loader_path/${lib}`, target]);
    }
  }
  for (const lib of dylibs) {
    runInstallNameTool([
      "-id",
      `@loader_path/${lib}`,
      path.join(patchRoot, lib),
    ]);
  }

  fs.writeFileSync(markerFile, `${markerValue}\n`);
  return patchRoot;
}

export async function startRender(options) {
  const {
    renderId,
    projectId,
    videoPath,
    captions,
    customStyles = {},
    selectedStyle = "tiktok",
    language = "en",
    captionPosition = { x: 50, y: 85 },
    fps = 30,
    videoWidth = 1080,
    videoHeight = 1920,
    videoDuration = 60,
    browserExecutable,
    onProgress,
    onBundleProgress,
  } = options;

  const safeFps = finitePositive(fps, 30);
  const safeDurationSec = finitePositive(videoDuration, 60);
  const safeWidth = Math.floor(finitePositive(videoWidth, 1080));
  const safeHeight = Math.floor(finitePositive(videoHeight, 1920));
  const durationInFrames = Math.max(1, Math.ceil(safeDurationSec * safeFps));

  let videoServer = null;
  /** H.264 proxy on disk when the source is HEVC — deleted in `finally`. */
  let hevcProxyPath = null;
  try {
    let pathToServe = videoPath;
    try {
      if (await isHevcVideoFile(videoPath)) {
        hevcProxyPath = path.join(
          app.getPath("temp"),
          `auto-captions-h264-proxy-${renderId}.mp4`,
        );
        onBundleProgress?.({
          label: "Converting HEVC (H.265) for export…",
          percent: 0,
          indeterminate: true,
        });
        await transcodeHevcToH264ForRemotion(videoPath, hevcProxyPath);
        pathToServe = hevcProxyPath;
      }
    } catch (e) {
      if (hevcProxyPath && fs.existsSync(hevcProxyPath)) {
        fs.rmSync(hevcProxyPath, { force: true });
        hevcProxyPath = null;
      }
      throw e;
    }

    const { server, url: videoSrc } = await startVideoHttpServer(pathToServe);
    videoServer = server;

    const inputProps = {
      videoSrc,
      captions,
      customStyles,
      selectedStyle,
      language,
      captionPosition,
      durationInFrames,
      fps: safeFps,
      videoWidth: safeWidth,
      videoHeight: safeHeight,
    };

    console.log("[render] start", {
      renderId,
      durationInFrames,
      fps: safeFps,
      videoDurationSec: safeDurationSec,
      width: safeWidth,
      height: safeHeight,
    });

    onBundleProgress?.({
      label: "Preparing composition…",
      percent: 0,
      indeterminate: true,
    });
    const { location: serveUrl } = await getBundleLocation((pct) => {
      onBundleProgress?.({
        label: `Bundling composition ${Math.round(pct)}%`,
        percent: pct,
        indeterminate: false,
      });
    });

    const resolvedBrowserExecutable =
      resolveBrowserExecutable(browserExecutable);
    const binariesDirectory = getRemotionBinariesDirectory();
    const binariesOpt = binariesDirectory ? { binariesDirectory } : {};
    const browserOpt = resolvedBrowserExecutable
      ? { browserExecutable: resolvedBrowserExecutable }
      : {};

    onBundleProgress?.({
      label: "Preparing renderer…",
      percent: 100,
      indeterminate: true,
    });
    if (!resolvedBrowserExecutable) {
      onBundleProgress?.({
        label: "Downloading renderer browser…",
        percent: 0,
        indeterminate: true,
      });
    }
    await ensureBrowser({ ...browserOpt, ...binariesOpt });

    onBundleProgress?.({
      label: "Loading composition…",
      percent: 100,
      indeterminate: true,
    });
    const composition = await selectComposition({
      serveUrl,
      id: "CaptionedVideo",
      inputProps,
      timeoutInMilliseconds: REMOTION_DELAY_RENDER_TIMEOUT_MS,
      ...binariesOpt,
      ...browserOpt,
    });

    const rendersDir = getRendersDir(projectId);
    const timestamp = Date.now();
    const outputPath = path.join(rendersDir, `render-${timestamp}.mp4`);

    const { cancelSignal, cancel } = makeCancelSignal();
    activeCancels.set(renderId, cancel);

    const rawDurationFrames =
      Number.isFinite(composition.durationInFrames) &&
      composition.durationInFrames > 0
        ? composition.durationInFrames
        : durationInFrames;
    const totalFrames = Math.max(
      1,
      Number.isFinite(rawDurationFrames) && rawDurationFrames > 0
        ? Math.floor(rawDurationFrames)
        : 1,
    );

    let nextLogPct = 0;

    try {
      await renderMedia({
        composition,
        serveUrl,
        codec: "h264",
        outputLocation: outputPath,
        inputProps,
        timeoutInMilliseconds: REMOTION_DELAY_RENDER_TIMEOUT_MS,
        crf: 18,
        x264Preset: "slow",
        pixelFormat: "yuv420p",
        concurrency: 1,
        overwrite: true,
        verbose: true,
        ...binariesOpt,
        ...browserOpt,
        chromiumOptions: {
          disableWebSecurity: true,
        },
        cancelSignal,
        onProgress: ({ progress, renderedFrames, stitchStage }) => {
          const rfRaw = typeof renderedFrames === "number" ? renderedFrames : 0;
          const rf =
            Number.isFinite(rfRaw) && rfRaw >= 0 ? Math.floor(rfRaw) : 0;
          let safeProgress =
            typeof progress === "number" && Number.isFinite(progress)
              ? Math.max(0, Math.min(1, progress))
              : rf / totalFrames;
          if (!Number.isFinite(safeProgress)) {
            safeProgress = rf / totalFrames;
          }
          if (!Number.isFinite(safeProgress)) {
            safeProgress = 0;
          }
          const pct = Math.min(100, Math.floor(safeProgress * 100));
          if (pct >= nextLogPct) {
            console.log("[render] progress", {
              renderId,
              pct,
              renderedFrames: rf,
              totalFrames,
              stitchStage,
            });
            nextLogPct += 10;
          }
          onProgress?.(safeProgress, rf, totalFrames, stitchStage ?? null);
        },
      });
    } finally {
      activeCancels.delete(renderId);
    }

    return outputPath;
  } finally {
    await stopVideoHttpServer(videoServer);
    if (hevcProxyPath && fs.existsSync(hevcProxyPath)) {
      try {
        fs.rmSync(hevcProxyPath, { force: true });
      } catch {
        /* ignore */
      }
    }
  }
}
