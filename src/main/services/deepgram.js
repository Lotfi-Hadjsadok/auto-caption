import fs from "fs";
import { DeepgramClient } from "@deepgram/sdk";
import { getPrisma } from "../db/client.js";

const LANGUAGE_ALIASES = {
  arabic: "ar",
  english: "en",
  spanish: "es",
  french: "fr",
  german: "de",
  portuguese: "pt",
  italian: "it",
  dutch: "nl",
  japanese: "ja",
  korean: "ko",
  chinese: "zh",
  russian: "ru",
  polish: "pl",
  turkish: "tr",
  ukrainian: "uk",
  hindi: "hi",
  swedish: "sv",
  norwegian: "no",
  danish: "da",
  finnish: "fi",
  indonesian: "id",
};

function normalizeLanguage(language = "en") {
  const normalized = String(language).trim().toLowerCase();
  if (!normalized) return "en";
  if (LANGUAGE_ALIASES[normalized]) return LANGUAGE_ALIASES[normalized];
  if (normalized.includes("-")) return normalized.split("-")[0];
  return normalized;
}

function buildListenOptions(language = "en") {
  return {
    model: "nova-3",
    language: normalizeLanguage(language),
    smart_format: true,
    punctuate: true,
    utterances: true,
    endpointing: 100,
    diarize: true,
  };
}

function getClient() {
  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) throw new Error("Deepgram API key is not configured");
  return new DeepgramClient({ apiKey });
}

function mapDeepgramWords(raw) {
  return (raw || []).map((w) => ({
    // Utterance-level words often use `punctuated_word`; channel words use `word`.
    word: (w.punctuated_word ?? w.word ?? "").trim(),
    start: w.start ?? 0,
    end: w.end ?? 0,
  }));
}

/**
 * Normalizes the v1/listen JSON response into the transcript shape used by captions.
 * Same shape for file upload, URL body `{"url":"..."}`, or raw REST.
 */
function transcriptFromListenResponse(response) {
  const metadata = response.metadata;
  const channel = response.results?.channels?.[0];
  const alt = channel?.alternatives?.[0];

  let words = mapDeepgramWords(alt?.words);
  if (!words.length && response.results?.utterances?.length) {
    words = mapDeepgramWords(
      response.results.utterances.flatMap((u) => u.words || []),
    );
  }

  let duration = metadata?.duration ?? 0;
  const maxWordEnd = words.reduce((m, w) => Math.max(m, w.end ?? 0), 0);
  if ((!duration || duration <= 0) && maxWordEnd > 0) {
    duration = maxWordEnd;
  }

  const language = normalizeLanguage(channel?.detected_language || "en");

  if (words.length) {
    return { words, language, duration };
  }

  const transcript = alt?.transcript?.trim() || "";
  if (!transcript) {
    return { words: [], language, duration, segments: [] };
  }

  return {
    words: [],
    language,
    duration,
    segments: [{ start: 0, end: duration, text: transcript }],
  };
}

/**
 * Returns a transcript shape compatible with buildCaptionsFromTranscript:
 * { words?, segments?, language, duration }
 */
export async function transcribeAudio(audioPath, language = "en") {
  const client = getClient();
  const stream = fs.createReadStream(audioPath);
  const response = await client.listen.v1.media.transcribeFile(
    stream,
    buildListenOptions(language),
    { queryParams: { words: true } },
  );

  return transcriptFromListenResponse(response);
}

/**
 * Same as transcribeAudio but for a remote audio URL (Deepgram fetches the file).
 */
export async function transcribeRemoteUrl(audioUrl, language = "en") {
  const client = getClient();
  const response = await client.listen.v1.media.transcribeUrl(
    { url: audioUrl, ...buildListenOptions(language) },
    { queryParams: { words: true } },
  );

  return transcriptFromListenResponse(response);
}

export async function loadApiKey() {
  const db = getPrisma();
  const settings = await db.settings.findUnique({ where: { id: "singleton" } });
  const key = settings?.deepgramApiKey?.trim();
  if (key) process.env.DEEPGRAM_API_KEY = key;
}
