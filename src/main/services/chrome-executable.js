import fs from "fs";
import path from "path";

/**
 * On macOS, the user might select a .app bundle instead of the binary inside.
 * Resolve the actual Chromium executable from a .app bundle path.
 */
function resolveAppBundle(p) {
  if (!p || process.platform !== "darwin" || !p.endsWith(".app")) return p;
  const appName = path.basename(p, ".app");
  const candidates = [
    path.join(p, "Contents", "MacOS", appName),
    path.join(p, "Contents", "MacOS", "Google Chrome"),
    path.join(p, "Contents", "MacOS", "Brave Browser"),
    path.join(p, "Contents", "MacOS", "Microsoft Edge"),
    path.join(p, "Contents", "MacOS", "Chromium"),
    path.join(p, "Contents", "MacOS", "Arc"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return p;
}

/** Typical install locations for Chromium-based browsers (Remotion uses Puppeteer / CDP). */
function candidateChromePaths() {
  const { platform } = process;
  if (platform === "darwin") {
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Arc.app/Contents/MacOS/Arc",
    ];
  }
  if (platform === "win32") {
    const local = process.env.LOCALAPPDATA || "";
    const programFiles = process.env["ProgramFiles"] || "C:\\Program Files";
    const programFilesX86 =
      process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    return [
      path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(
        programFilesX86,
        "Google",
        "Chrome",
        "Application",
        "chrome.exe",
      ),
      path.join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(
        programFilesX86,
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      ),
      path.join(
        local,
        "BraveSoftware",
        "Brave-Browser",
        "Application",
        "brave.exe",
      ),
    ];
  }
  return [
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/usr/bin/microsoft-edge-stable",
    "/snap/bin/chromium",
  ];
}

export function findInstalledChromiumExecutable() {
  for (const p of candidateChromePaths()) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * @param {{ chromeExecutablePath?: string | null; useSystemChromeForRender?: boolean | null }} settingsRow
 * @returns {{ executable: string | null; label: string }}
 */
export function resolveRenderBrowserExecutable(settingsRow) {
  const envPath =
    process.env.REMOTION_BROWSER_EXECUTABLE?.trim() ||
    process.env.AUTO_CAPTIONS_BROWSER?.trim();
  if (envPath) {
    if (!fs.existsSync(envPath)) {
      throw new Error(`REMOTION_BROWSER_EXECUTABLE not found: ${envPath}`);
    }
    return { executable: envPath, label: `env: ${envPath}` };
  }

  const rawCustom = settingsRow?.chromeExecutablePath?.trim();
  if (rawCustom) {
    const custom = resolveAppBundle(rawCustom);
    if (!fs.existsSync(custom)) {
      throw new Error(
        `Custom browser path not found: ${custom}${rawCustom !== custom ? ` (resolved from ${rawCustom})` : ""}`,
      );
    }
    return { executable: custom, label: custom };
  }

  if (settingsRow?.useSystemChromeForRender) {
    const found = findInstalledChromiumExecutable();
    if (!found) {
      throw new Error(
        "No Chromium-based browser found (Chrome, Edge, Brave, or Chromium). Install one or set a custom path.",
      );
    }
    return { executable: found, label: found };
  }

  return {
    executable: null,
    label: "Remotion Chrome Headless Shell (bundled)",
  };
}
