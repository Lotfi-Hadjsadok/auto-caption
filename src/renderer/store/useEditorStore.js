import { create } from "zustand";
import { api } from "../lib/api";
import { DEFAULT_CAPTION_STYLES } from "../lib/captionStyleUtils";
import {
  normalizeOutputAspectPresetId,
  OUTPUT_ASPECT_MATCH_ID,
} from "../lib/outputAspectPresets.js";

function loadPersistedCaptionStyles() {
  try {
    const raw = localStorage.getItem("captionCustomStyles");
    if (!raw) return { ...DEFAULT_CAPTION_STYLES };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CAPTION_STYLES, ...parsed };
  } catch {
    return { ...DEFAULT_CAPTION_STYLES };
  }
}

function persistCaptionStyles(next) {
  try {
    localStorage.setItem("captionCustomStyles", JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

function loadOutputAspectPresetId() {
  try {
    const raw = localStorage.getItem("outputAspectPresetId");
    return normalizeOutputAspectPresetId(raw);
  } catch {
    return OUTPUT_ASPECT_MATCH_ID;
  }
}

function persistOutputAspectPresetId(id) {
  try {
    localStorage.setItem(
      "outputAspectPresetId",
      normalizeOutputAspectPresetId(id),
    );
  } catch {
    /* ignore */
  }
}

export const useEditorStore = create((set, get) => ({
  captions: [],
  captionLanguage: "",
  selectedStyle: "tiktok",
  captionCustomStyles: loadPersistedCaptionStyles(),
  outputAspectPresetId: loadOutputAspectPresetId(),
  loading: false,
  projectId: null,

  loadCaptions: async (projectId) => {
    set({ loading: true });
    const { captions: rows, language } = await api.getCaptions(projectId);
    const captions = rows.map((row) => ({
      ...row,
      words: JSON.parse(row.words),
    }));
    set({
      captions,
      captionLanguage: language ?? "",
      loading: false,
      projectId,
    });
  },

  setStyle: (style) => set({ selectedStyle: style }),

  setCaptionCustomStyles: (patch) =>
    set((s) => {
      const captionCustomStyles = { ...s.captionCustomStyles, ...patch };
      persistCaptionStyles(captionCustomStyles);
      return { captionCustomStyles };
    }),

  setOutputAspectPresetId: (presetId) =>
    set(() => {
      const outputAspectPresetId = normalizeOutputAspectPresetId(presetId);
      persistOutputAspectPresetId(outputAspectPresetId);
      return { outputAspectPresetId };
    }),

  updateWord: async (captionId, wordIdx, patch) => {
    const { captions } = get();
    const caption = captions.find((c) => c.id === captionId);
    if (!caption) return;

    const newWords = caption.words.map((w, i) =>
      i === wordIdx ? { ...w, ...patch } : w,
    );
    const updated = { ...caption, words: newWords };

    set((state) => ({
      captions: state.captions.map((c) => (c.id === captionId ? updated : c)),
    }));

    await api.updateCaption(captionId, { words: JSON.stringify(newWords) });
  },

  patchCaption: async (captionId, patch) => {
    const payload = { ...patch };
    if (payload.words !== undefined && typeof payload.words !== "string") {
      payload.words = JSON.stringify(payload.words);
    }
    const row = await api.updateCaption(captionId, payload);
    const words =
      typeof row.words === "string" ? JSON.parse(row.words) : row.words;
    set((state) => ({
      captions: state.captions
        .map((c) => (c.id === captionId ? { ...c, ...row, words } : c))
        .sort((a, b) => a.segmentIndex - b.segmentIndex),
    }));
  },

  createCaption: async (atTime) => {
    const { projectId } = get();
    if (!projectId) return;
    const row = await api.createCaption(projectId, { atTime });
    if (!row) return;
    const words = JSON.parse(row.words);
    set((state) => ({
      captions: [...state.captions, { ...row, words }].sort(
        (a, b) => a.segmentIndex - b.segmentIndex,
      ),
    }));
  },

  deleteCaption: async (captionId) => {
    await api.deleteCaption(captionId);
    set((state) => ({
      captions: state.captions.filter((c) => c.id !== captionId),
    }));
  },

  addWordToCaption: async (captionId, rawWord) => {
    const word = String(rawWord || "").trim();
    if (!word) return;
    const caption = get().captions.find((c) => c.id === captionId);
    if (!caption) return;
    const span = Math.max(0.2, caption.endTime - caption.startTime);
    const step = Math.max(0.08, span / (caption.words.length + 1));
    const last = caption.words[caption.words.length - 1];
    const start = last
      ? Math.min(caption.endTime - step, last.end)
      : caption.startTime;
    const nextWords = [
      ...caption.words,
      {
        word,
        start,
        end: Math.min(caption.endTime, start + step),
        highlight: false,
        emoji: null,
      },
    ];
    await get().patchCaption(captionId, {
      words: nextWords,
      text: nextWords
        .map((w) => w.word)
        .join(" ")
        .trim(),
    });
  },

  reset: () =>
    set({
      captions: [],
      captionLanguage: "",
      selectedStyle: "tiktok",
      projectId: null,
    }),

  clearCaptions: () =>
    set((s) => ({ captions: [], captionLanguage: s.captionLanguage })),
}));
