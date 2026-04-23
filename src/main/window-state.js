import { BrowserWindow } from "electron";

/** Current main window — set in createWindow after BrowserWindow is created. */
let mainWindowRef = null;

export function setMainWindow(win) {
  mainWindowRef = win;
}

export function getMainWindow() {
  if (mainWindowRef && !mainWindowRef.isDestroyed()) return mainWindowRef;
  const focused = BrowserWindow.getFocusedWindow();
  if (focused) return focused;
  const all = BrowserWindow.getAllWindows();
  return all[0] ?? null;
}
