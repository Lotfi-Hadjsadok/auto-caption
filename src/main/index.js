import { app, BrowserWindow, shell, Menu } from "electron";
import path from "path";
import { existsSync } from "node:fs";
import started from "electron-squirrel-startup";

/**
 * esbuild's Node.js wrapper resolves its native binary via __dirname, which
 * points inside app.asar. Electron patches fs calls for asar paths but never
 * patches child_process.spawn, so spawning a binary "inside" the archive fails
 * with ENOTDIR. Setting ESBUILD_BINARY_PATH before @remotion/bundler runs
 * forces esbuild to use the unpacked copy instead.
 */
function patchEsbuildBinaryPath() {
  if (process.env.ESBUILD_BINARY_PATH) return;
  const appPath = app.getAppPath();
  if (!appPath.includes("app.asar")) return;
  const unpackedRoot = appPath.replace(
    /app\.asar(?=[/\\]|$)/g,
    "app.asar.unpacked",
  );
  const binaryName = process.platform === "win32" ? "esbuild.exe" : "esbuild";
  const platformKey = `${process.platform}-${process.arch}`;
  const candidate = path.join(
    unpackedRoot,
    "node_modules",
    "@esbuild",
    platformKey,
    "bin",
    binaryName,
  );
  if (existsSync(candidate)) {
    process.env.ESBUILD_BINARY_PATH = candidate;
  }
}

patchEsbuildBinaryPath();
import { runMigrations } from "./db/migrate.js";
import { disconnectPrisma } from "./db/client.js";
import { loadApiKeysFromDatabase } from "./config/api-keys.js";
import { registerProjectHandlers } from "./ipc/projects.js";
import { registerProcessingHandlers } from "./ipc/processing.js";
import { registerRenderHandlers } from "./ipc/render.js";
import { setMainWindow } from "./window-state.js";

if (started) app.quit();

let mainWindow;

async function createWindow() {
  const preloadPathCandidates = [
    path.join(__dirname, "index.js"),
    path.join(__dirname, "preload.js"),
  ];
  const preloadPath =
    preloadPathCandidates.find((candidate) => existsSync(candidate)) ??
    preloadPathCandidates[0];

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: "#0a0a0a",
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  setMainWindow(mainWindow);
  mainWindow.on("closed", () => {
    setMainWindow(null);
  });

  registerRenderHandlers();
  registerProjectHandlers(mainWindow);
  registerProcessingHandlers(mainWindow);

  if (!app.isPackaged && MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    const rendererHtmlCandidates = [
      // Electron Forge + plugin-vite packaged layout.
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
      // electron-builder + Vite bundled layout.
      path.join(app.getAppPath(), "index.html"),
      path.join(__dirname, "../../index.html"),
    ];
    const rendererHtmlPath = rendererHtmlCandidates.find((candidate) =>
      existsSync(candidate),
    );

    if (!rendererHtmlPath) {
      throw new Error(
        `Unable to locate renderer index.html. Checked: ${rendererHtmlCandidates.join(
          ", ",
        )}`,
      );
    }

    mainWindow.loadFile(rendererHtmlPath);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception in main:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection in main:", reason);
});

function buildMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        { type: "separator" },
        { role: "front" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  try {
    await runMigrations();
  } catch (err) {
    console.error("Migration failed (non-fatal):", err.message);
  }
  try {
    await loadApiKeysFromDatabase();
  } catch (err) {
    console.error("API key load failed (non-fatal):", err.message);
  }
  buildMenu();
  await createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", async () => {
  await disconnectPrisma();
  if (process.platform !== "darwin") app.quit();
});
