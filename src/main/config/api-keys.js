import { getPrisma } from "../db/client.js";

const state = {
  deepgram: "",
  openai: "",
  gemini: "",
};

export function setApiKeysFromSettingsRow(row) {
  state.deepgram = row?.deepgramApiKey?.trim() ?? "";
  state.openai = row?.openaiApiKey?.trim() ?? "";
  state.gemini = row?.geminiApiKey?.trim() ?? "";
}

export async function loadApiKeysFromDatabase() {
  const db = getPrisma();
  const row = await db.settings.findUnique({ where: { id: "singleton" } });
  setApiKeysFromSettingsRow(row ?? {});
}

export function getDeepgramApiKey() {
  return state.deepgram;
}

export function getOpenaiApiKey() {
  return state.openai;
}

export function getGeminiApiKey() {
  return state.gemini;
}
