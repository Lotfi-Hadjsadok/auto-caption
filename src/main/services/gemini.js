import { GoogleGenerativeAI } from "@google/generative-ai";
import { getPrisma } from "../db/client.js";

const CHUNK_SIZE = 150;

const SYSTEM_PROMPT = `You are a transcription corrector. You receive a JSON array of words extracted from automatic speech-to-text transcription. The audio may contain Arabic (including Moroccan Darija dialect), French, English, or a mix of languages (code-switching).

Your task:
- Fix obvious transcription errors and mis-heard words
- Correct Darija words that were transcribed into wrong letters or confused with MSA/French
- Handle code-switching naturally (Arabic + Darija + French + English mixed speech)
- You MUST return EXACTLY the same number of words as the input — do NOT add or remove any
- Return ONLY a valid JSON array of strings with no explanation, no markdown, nothing else

Input: ["word1", "word2", ...]
Output: ["corrected1", "corrected2", ...]`;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("Gemini API key is not configured");
  return new GoogleGenerativeAI(apiKey);
}

export async function loadApiKey() {
  const db = getPrisma();
  const settings = await db.settings.findUnique({ where: { id: "singleton" } });
  const key = settings?.geminiApiKey?.trim();
  if (key) process.env.GEMINI_API_KEY = key;
}

export function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function cleanChunk(model, words) {
  const input = JSON.stringify(words.map((w) => w.word));
  const result = await model.generateContent(
    `${SYSTEM_PROMPT}\n\nInput: ${input}`,
  );
  const text = result.response.text().trim();

  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return words;

  let corrected;
  try {
    corrected = JSON.parse(jsonMatch[0]);
  } catch {
    return words;
  }

  if (!Array.isArray(corrected) || corrected.length !== words.length) {
    return words;
  }

  return words.map((w, i) => ({
    ...w,
    word: String(corrected[i]).trim() || w.word,
  }));
}

export async function cleanTranscriptWords(words) {
  if (!words.length) return words;

  const client = getClient();
  const model = client.getGenerativeModel({ model: "gemini-2.5-flash" });

  const cleaned = [];
  for (let i = 0; i < words.length; i += CHUNK_SIZE) {
    const chunk = words.slice(i, i + CHUNK_SIZE);
    const result = await cleanChunk(model, chunk);
    cleaned.push(...result);
  }

  return cleaned;
}
