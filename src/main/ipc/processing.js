import { ipcMain } from "electron";
import { getPrisma } from "../db/client.js";
import { projectFilePath } from "../services/storage.js";
import { wipeProjectDerivedArtifacts } from "../services/project-cleanup.js";
import { extractAudio, extractThumbnail } from "../services/ffmpeg.js";
import { loadApiKeysFromDatabase } from "../config/api-keys.js";
import { transcribeAudio } from "../services/deepgram.js";
import { transcribeAudio as transcribeWithWhisper } from "../services/whisper.js";
import {
  cleanTranscriptWords,
  isConfigured as isGeminiConfigured,
} from "../services/gemini.js";
import {
  buildCaptionsFromTranscript,
  normalizeCaptionLanguage,
  saveCaptionsFile,
} from "../services/captions.js";
import { processingQueue } from "../jobs/queue.js";
import fs from "fs";

function sendProgress(mainWindow, projectId, stage, detail = "") {
  mainWindow.webContents.send("job:progress", { projectId, stage, detail });
}

export function registerProcessingHandlers(mainWindow) {
  ipcMain.handle(
    "processing:start",
    async (
      _,
      projectId,
      language = "en",
      transcriptionModel = "deepgram",
      style = null,
    ) => {
      const db = getPrisma();

      return processingQueue.enqueue(projectId, async () => {
        try {
          await loadApiKeysFromDatabase();

          const project = await db.project.findUnique({
            where: { id: projectId },
          });
          if (!project) throw new Error("Project not found");

          const normalizedLanguage = String(language || "")
            .trim()
            .toLowerCase()
            .split(/[-_]/)[0];
          if (!normalizedLanguage) {
            throw new Error(
              "Select a video language before generating captions.",
            );
          }

          wipeProjectDerivedArtifacts(projectId);
          await db.caption.deleteMany({ where: { projectId } });
          await db.render.deleteMany({ where: { projectId } });

          // Step 1: Extract audio
          sendProgress(
            mainWindow,
            projectId,
            "extracting",
            "Extracting audio...",
          );
          await db.project.update({
            where: { id: projectId },
            data: {
              status: "extracting",
              errorMessage: null,
              audioPath: null,
              thumbnailPath: null,
              captionsPath: null,
              captionLanguage: null,
            },
          });

          const audioPath = projectFilePath(projectId, "audio.wav");
          await extractAudio(project.videoPath, audioPath);
          await db.project.update({
            where: { id: projectId },
            data: { audioPath },
          });

          // Step 2: Extract thumbnail
          const thumbnailPath = projectFilePath(projectId, "thumbnail.jpg");
          await extractThumbnail(project.videoPath, thumbnailPath).catch(
            () => null,
          );
          await db.project.update({
            where: { id: projectId },
            data: { thumbnailPath },
          });

          // Step 3: Transcribe
          sendProgress(
            mainWindow,
            projectId,
            "transcribing",
            transcriptionModel === "whisper"
              ? "Transcribing with OpenAI Whisper..."
              : "Transcribing with Deepgram...",
          );
          await db.project.update({
            where: { id: projectId },
            data: { status: "transcribing" },
          });

          const transcript =
            transcriptionModel === "whisper"
              ? await transcribeWithWhisper(audioPath, normalizedLanguage)
              : await transcribeAudio(audioPath, normalizedLanguage);
          const videoDuration = project.duration ?? 0;
          if (
            (!transcript.duration || transcript.duration <= 0) &&
            videoDuration > 0
          ) {
            transcript.duration = videoDuration;
          }
          if (transcript.segments?.length && videoDuration > 0) {
            transcript.segments = transcript.segments.map((s) => ({
              ...s,
              end: s.end > 0 ? s.end : videoDuration,
            }));
          }
          // Step 3.5: Clean transcript with Gemini (optional — skipped if no key)
          if (transcript.words?.length && isGeminiConfigured()) {
            sendProgress(
              mainWindow,
              projectId,
              "cleaning",
              "Cleaning transcript with Gemini…",
            );
            await db.project.update({
              where: { id: projectId },
              data: { status: "cleaning" },
            });
            transcript.words = await cleanTranscriptWords(transcript.words);
          }

          const transcriptPath = projectFilePath(projectId, "transcript.json");
          fs.writeFileSync(
            transcriptPath,
            JSON.stringify(transcript, null, 2),
            "utf-8",
          );

          // Step 4: Build captions
          sendProgress(
            mainWindow,
            projectId,
            "captioning",
            "Building captions...",
          );
          await db.project.update({
            where: { id: projectId },
            data: { status: "captioning" },
          });

          const captions = await buildCaptionsFromTranscript(transcript);
          const captionsPath = projectFilePath(projectId, "captions.json");
          saveCaptionsFile(captionsPath, captions);

          // Step 5: Store captions in DB
          await db.caption.createMany({
            data: captions.segments.map((seg, i) => ({
              projectId,
              segmentIndex: i,
              startTime: seg.start,
              endTime: seg.end,
              text: seg.text,
              words: JSON.stringify(seg.words),
            })),
          });

          const resolvedLanguage = normalizeCaptionLanguage(
            captions.language ?? transcript.language ?? normalizedLanguage,
          );

          await db.project.update({
            where: { id: projectId },
            data: {
              status: "ready",
              captionsPath,
              captionLanguage: resolvedLanguage,
            },
          });

          await db.settings.upsert({
            where: { id: "singleton" },
            create: {
              id: "singleton",
              defaultCaptionLanguage: resolvedLanguage,
              defaultTranscriptionModel: transcriptionModel,
              ...(style ? { defaultStyle: style } : {}),
            },
            update: {
              defaultCaptionLanguage: resolvedLanguage,
              defaultTranscriptionModel: transcriptionModel,
              ...(style ? { defaultStyle: style } : {}),
            },
          });

          sendProgress(mainWindow, projectId, "ready", "Processing complete");
          return { success: true };
        } catch (err) {
          await db.project.update({
            where: { id: projectId },
            data: { status: "failed", errorMessage: err.message },
          });
          sendProgress(mainWindow, projectId, "failed", err.message);
          throw err;
        }
      });
    },
  );

  ipcMain.handle("processing:getStatus", async (_, projectId) => {
    const db = getPrisma();
    return db.project.findUnique({
      where: { id: projectId },
      select: { status: true, errorMessage: true },
    });
  });
}
