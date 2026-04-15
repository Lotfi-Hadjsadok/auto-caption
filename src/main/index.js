import { app, BrowserWindow, shell, Menu } from "electron";
import path from "path";
import started from "electron-squirrel-startup";
import { runMigrations } from "./db/migrate.js";
import { disconnectPrisma } from "./db/client.js";
import { loadApiKeysFromDatabase } from "./config/api-keys.js";
import { registerProjectHandlers } from "./ipc/projects.js";
import { registerProcessingHandlers } from "./ipc/processing.js";
import { registerRenderHandlers } from "./ipc/render.js";

if (started) app.quit();

let mainWindow;

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: "#0a0a0a",
    webPreferences: {
      preload: path.join(__dirname, "index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  if (!app.isPackaged && MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }

  registerProjectHandlers(mainWindow);
  registerProcessingHandlers(mainWindow);
  registerRenderHandlers(mainWindow);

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
