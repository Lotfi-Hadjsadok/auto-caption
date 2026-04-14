import fs from "fs";
import path from "path";
import { projectFilePath, getRendersDir } from "./storage.js";

const DERIVED_ROOT_FILES = [
  "transcript.json",
  "captions.json",
  "audio.wav",
  "thumbnail.jpg",
];

/**
 * Removes derived artifacts so a project can be re-processed from the same source video.
 * Does not delete the source video file.
 */
export function wipeProjectDerivedArtifacts(projectId) {
  for (const name of DERIVED_ROOT_FILES) {
    try {
      fs.unlinkSync(projectFilePath(projectId, name));
    } catch {
      // ignore missing files
    }
  }
  try {
    const dir = getRendersDir(projectId);
    for (const name of fs.readdirSync(dir)) {
      try {
        fs.unlinkSync(path.join(dir, name));
      } catch {
        // ignore
      }
    }
  } catch {
    // renders dir may not exist yet
  }
}
