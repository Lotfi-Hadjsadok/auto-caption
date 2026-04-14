import fs from "fs";
import OpenAI from "openai";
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

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OpenAI API key is not configured");
  return new OpenAI({ apiKey });
}

function normalizeWhisperWords(words) {
  return (words || []).map((word) => ({
    word: String(word.word ?? "").trim(),
    start: Number(word.start ?? 0),
    end: Number(word.end ?? 0),
  }));
}

export async function transcribeAudio(audioPath, language = "en") {
  const client = getClient();
  const file = fs.createReadStream(audioPath);
  const normalizedLanguage = normalizeLanguage(language);
  const response = await client.audio.transcriptions.create({
    file,
    model: "whisper-1",
    language: normalizedLanguage,
    response_format: "verbose_json",
    timestamp_granularities: ["word"],
    prompt:
      "you are expert in darija you can use different languages in the same sentence",
    temperature: 0,
  });

  const words = normalizeWhisperWords(response.words);
  const duration =
    Number(response.duration ?? 0) ||
    words.reduce((maxEnd, word) => Math.max(maxEnd, word.end ?? 0), 0);

  const detectedLang = normalizeLanguage(
    response.language ?? normalizedLanguage,
  );

  if (words.length) {
    return { words, language: detectedLang, duration };
  }

  const transcript = String(response.text ?? "").trim();
  if (!transcript) {
    return { words: [], language: detectedLang, duration };
  }

  return {
    words: [],
    language: detectedLang,
    duration,
    segments: [{ start: 0, end: duration, text: transcript }],
  };
}

export async function loadApiKey() {
  const db = getPrisma();
  const settings = await db.settings.findUnique({ where: { id: "singleton" } });
  const key = settings?.openaiApiKey?.trim();
  if (key) process.env.OPENAI_API_KEY = key;
}
