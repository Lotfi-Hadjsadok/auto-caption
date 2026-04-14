export const api = window.api;

/** Safe file: URL for <video>/<img>; falls back if preload is old or path is invalid. */
export function fileUrlFromPath(filePath) {
  if (!filePath) return "";
  const bridge = window.api;
  if (bridge && typeof bridge.pathToFileURL === "function") {
    try {
      return bridge.pathToFileURL(filePath);
    } catch {
      /* path may be missing or invalid */
    }
  }
  return `file://${filePath}`;
}
