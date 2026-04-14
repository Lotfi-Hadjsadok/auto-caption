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

  // Render
  startRender: (projectId, style, ratio, customStyles) =>
    ipcRenderer.invoke("render:start", projectId, style, ratio, customStyles),
  cancelRender: (renderId) => ipcRenderer.invoke("render:cancel", renderId),
  getRenders: (projectId) => ipcRenderer.invoke("render:getAll", projectId),
  exportRender: (renderId, destDir) =>
    ipcRenderer.invoke("render:export", renderId, destDir),

  // Dialogs
  selectVideo: () => ipcRenderer.invoke("dialog:video"),
  selectExportDir: () => ipcRenderer.invoke("dialog:exportDir"),
  selectChromeExecutable: () => ipcRenderer.invoke("dialog:chromeExecutable"),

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
  onRenderLog: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("job:render-log", listener);
    return () => ipcRenderer.removeListener("job:render-log", listener);
  },
};

contextBridge.exposeInMainWorld("api", api);
