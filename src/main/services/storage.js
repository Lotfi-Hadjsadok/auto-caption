import { app } from "electron";
import fs from "fs";
import path from "path";

export function getProjectDir(projectId) {
  const dir = path.join(app.getPath("userData"), "projects", projectId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getRendersDir(projectId) {
  const dir = path.join(getProjectDir(projectId), "renders");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function projectFilePath(projectId, filename) {
  return path.join(getProjectDir(projectId), filename);
}

export function renderFilePath(projectId, renderId) {
  return path.join(getRendersDir(projectId), `${renderId}.mp4`);
}

export async function copyVideoToProject(projectId, sourcePath) {
  const dest = projectFilePath(projectId, "source.mp4");
  await fs.promises.copyFile(sourcePath, dest);
  return dest;
}
