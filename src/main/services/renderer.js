import { app } from "electron";
import path from "path";
import { getCompositorBinariesDirectory } from "./remotion-paths.js";
import { startVideoHttpServer } from "./video-http-server.js";

let bundleCache = null;

/** Webpack 0–100 → overall 13–28 (keeps bar moving during long first bundles). */
function bundleProgressToOverall(webpackPercent) {
  const w = Math.min(100, Math.max(0, webpackPercent));
  return 13 + Math.round((w / 100) * 15);
}

/** Previous encode scale 18–99 → 33–99 so prep steps can use 1–32. */
function mapEncodeProgress(oldPct) {
  const clamped = Math.min(99, Math.max(18, oldPct));
  return 33 + Math.round(((clamped - 18) / 81) * 66);
}

async function getBundle(report, log, throwIfCancelled) {
  if (bundleCache) return bundleCache;

  if (app.isPackaged) {
    bundleCache = path.join(
      process.resourcesPath,
      "remotion-bundle",
      "index.html",
    );
    log(`Using packaged bundle: ${bundleCache}`);
    return bundleCache;
  }

  log("Webpack bundling Remotion entry (watch terminal for webpack detail)…");
  const { bundle } = await import("@remotion/bundler");
  const entryPoint = path.join(app.getAppPath(), "remotion", "index.jsx");
  bundleCache = await bundle({
    entryPoint,
    enableCaching: true,
    onProgress: (webpackPercent) => {
      throwIfCancelled?.();
      report(bundleProgressToOverall(webpackPercent), { phase: "bundling" });
    },
  });
  log(`Webpack bundle ready (${bundleCache})`);
  return bundleCache;
}

const browserLogToUi = ({ type, text }) => {
  if (type === "error" || type === "warning") {
    return `[browser ${type}] ${text}`;
  }
  return null;
};

export async function renderVideo({
  videoPath,
  captions,
  style,
  customStyles = null,
  outputWidth = 1080,
  outputHeight = 1920,
  outputPath,
  onProgress,
  onLog,
  browserExecutable = null,
  browserLabel = "Remotion Chrome Headless Shell (bundled)",
  cancelSignal,
  throwIfCancelled,
}) {
  const log = (message) => {
    onLog?.(message);
  };

  const report = (n, meta) => {
    onProgress(n, meta);
  };

  const { renderMedia, selectComposition, ensureBrowser } =
    await import("@remotion/renderer");

  const binariesDirectory = getCompositorBinariesDirectory();

  log(
    app.isPackaged
      ? "Starting render pipeline…"
      : "Starting render pipeline (Remotion logs also print in this terminal).",
  );
  log(`Browser: ${browserLabel}`);
  report(1, { phase: "browser" });

  let lastBrowserDlPct = -1;
  await ensureBrowser({
    browserExecutable,
    logLevel: "info",
    onBrowserDownload: () => ({
      version: null,
      onProgress: ({ percent }) => {
        throwIfCancelled?.();
        const p = Math.max(1, Math.min(12, Math.round(percent * 12)));
        report(p, { phase: "browser" });
        const pct = Math.round(percent * 100);
        if (pct >= lastBrowserDlPct + 10 || percent >= 1) {
          lastBrowserDlPct = pct;
          log(`Chromium download / verify: ${pct}%`);
        }
      },
    }),
  });
  throwIfCancelled?.();
  log(
    browserExecutable
      ? "Using your Chromium-based browser for this render."
      : "Chromium ready.",
  );

  report(13, { phase: "bundling" });

  const serveUrl = await getBundle(report, log, throwIfCancelled);
  throwIfCancelled?.();
  report(29, { phase: "composition" });

  const videoServer = await startVideoHttpServer(videoPath);
  throwIfCancelled?.();
  log(
    `Video URL for Remotion: ${videoServer.url} (local HTTP avoids file:// hangs in headless Chrome)`,
  );

  const inputProps = {
    videoSrc: videoServer.url,
    captions,
    style,
    customStyles,
    outputWidth: Math.max(2, Math.round(Number(outputWidth)) || 1080),
    outputHeight: Math.max(2, Math.round(Number(outputHeight)) || 1920),
  };

  const forwardBrowserLog = (entry) => {
    const line = browserLogToUi(entry);
    if (line) log(line);
  };

  try {
    log('Selecting composition "CaptionedVideo"…');
    const composition = await selectComposition({
      serveUrl,
      id: "CaptionedVideo",
      inputProps,
      binariesDirectory,
      browserExecutable,
      logLevel: "info",
      onBrowserLog: forwardBrowserLog,
    });
    throwIfCancelled?.();
    const totalFrames = composition.durationInFrames;
    const fps = composition.fps ?? 30;
    log(
      `Composition: ${totalFrames} frames @ ${fps} fps → ${(totalFrames / fps).toFixed(1)}s`,
    );
    report(32, { phase: "encoding" });

    let lastEncodeLogPct = -1;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outputPath,
      inputProps,
      binariesDirectory,
      browserExecutable,
      logLevel: "info",
      onBrowserLog: forwardBrowserLog,
      cancelSignal,
      onStart: () => {
        log(`Writing video to: ${outputPath}`);
        report(33, { phase: "encoding" });
      },
      onProgress: ({ progress, renderedFrames, encodedFrames }) => {
        const fromRemotion = Math.round(
          Math.min(1, Math.max(0, progress)) * 100,
        );
        let frameWeighted = 0;
        if (totalFrames > 0 && (renderedFrames > 0 || encodedFrames > 0)) {
          frameWeighted = Math.min(
            99,
            Math.round(
              ((70 * renderedFrames + 30 * encodedFrames) / totalFrames) * 100,
            ),
          );
        }
        const combined = Math.max(fromRemotion, frameWeighted);
        const raw = Math.min(99, Math.max(18, combined));
        const pct = mapEncodeProgress(raw);
        if (pct - lastEncodeLogPct >= 5 || pct >= 98) {
          lastEncodeLogPct = pct;
          log(
            `Encode ~${pct}% (rendered ${renderedFrames}/${totalFrames}, muxed ${encodedFrames}/${totalFrames})`,
          );
        }
        report(pct, { phase: "encoding" });
      },
      concurrency: 1,
    });
    log("Render finished.");
  } finally {
    await videoServer.close();
  }
}
