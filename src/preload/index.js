const { contextBridge, ipcRenderer } = require("electron");
const { pathToFileURL } = require("node:url");

const api = {
  /** `darwin` | `win32` | `linux` — for layout safe zones (e.g. macOS traffic lights). */
  platform: process.platform,
  /** False when running from source (`npm start`); true for installed `.app` / packaged builds. */
  isPackaged: process.defaultApp !== true,
  pathToFileURL: (filePath) => {
    if (!filePath || typeof filePath !== "string") return "";
    try {
      return pathToFileURL(filePath).href;
    } catch {
      return `file://${filePath}`;
    }
  },
  // Projects
  getProjects: () => ipcRenderer.invoke("projects:getAll"),
  getProject: (id) => ipcRenderer.invoke("projects:getOne", id),
  createProject: (name, videoPath) =>
    ipcRenderer.invoke("projects:create", { name, videoPath }),
  deleteProject: (id) => ipcRenderer.invoke("projects:delete", id),
  getCaptions: (projectId) =>
    ipcRenderer.invoke("projects:getCaptions", projectId),
  setCaptionLanguage: (projectId, language) =>
    ipcRenderer.invoke("projects:setCaptionLanguage", projectId, language),
  updateCaption: (id, data) =>
    ipcRenderer.invoke("projects:updateCaption", id, data),
  createCaption: (projectId, options) =>
    ipcRenderer.invoke("projects:createCaption", projectId, options),
  deleteCaption: (captionId) =>
    ipcRenderer.invoke("projects:deleteCaption", captionId),

  // Processing
  startProcessing: (projectId, language, transcriptionModel, style) =>
    ipcRenderer.invoke(
      "processing:start",
      projectId,
      language,
      transcriptionModel,
      style,
    ),
  getProcessingStatus: (projectId) =>
    ipcRenderer.invoke("processing:getStatus", projectId),

  // Dialogs
  selectVideo: () => ipcRenderer.invoke("dialog:video"),

  // Settings
  getSettings: () => ipcRenderer.invoke("settings:get"),
  updateSettings: (data) => ipcRenderer.invoke("settings:update", data),

  // Shell
  showItemInFolder: (filePath) =>
    ipcRenderer.invoke("shell:showItemInFolder", filePath),

  // Push events from main
  onProgress: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("job:progress", listener);
    return () => ipcRenderer.removeListener("job:progress", listener);
  },

  // Render
  getVideoMetadata: (projectId) =>
    ipcRenderer.invoke("render:getVideoMetadata", projectId),
  selectOutputDir: () => ipcRenderer.invoke("render:selectOutputDir"),
  startRender: (projectId, options) =>
    ipcRenderer.invoke("render:start", projectId, options),
  cancelRender: (renderId) => ipcRenderer.invoke("render:cancel", renderId),
  getLatestRender: (projectId) =>
    ipcRenderer.invoke("render:getLatest", projectId),
  onRenderProgress: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("render:progress", listener);
    return () => ipcRenderer.removeListener("render:progress", listener);
  },
  onRenderDone: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("render:done", listener);
    return () => ipcRenderer.removeListener("render:done", listener);
  },
  onRenderFailed: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("render:failed", listener);
    return () => ipcRenderer.removeListener("render:failed", listener);
  },
};

contextBridge.exposeInMainWorld("api", api);
