import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { app } from "electron";

export function resolveCompositorPackageName() {
  const { platform, arch } = process;
  if (platform === "darwin") {
    return arch === "arm64"
      ? "@remotion/compositor-darwin-arm64"
      : "@remotion/compositor-darwin-x64";
  }
  if (platform === "linux") {
    if (arch === "arm64") return "@remotion/compositor-linux-arm64-gnu";
    if (arch === "x64") return "@remotion/compositor-linux-x64-gnu";
  }
  if (platform === "win32" && arch === "x64") {
    return "@remotion/compositor-win32-x64-msvc";
  }
  return null;
}

/**
 * Remotion must load compositor native binaries from a real directory — not from inside app.asar.
 * @returns {string | null}
 */
export function getCompositorBinariesDirectory() {
  const pkg = resolveCompositorPackageName();
  if (!pkg) return null;

  if (app.isPackaged) {
    const unpackedRoot = app
      .getAppPath()
      .replace(/app\.asar$/, "app.asar.unpacked");
    const unpacked = path.join(unpackedRoot, "node_modules", pkg);
    if (fs.existsSync(path.join(unpacked, "package.json"))) {
      return unpacked;
    }
  }

  try {
    const require = createRequire(path.join(app.getAppPath(), "package.json"));
    return path.dirname(require.resolve(`${pkg}/package.json`));
  } catch {
    return null;
  }
}
