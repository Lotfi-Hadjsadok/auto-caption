import { create } from "zustand";
import { api } from "../lib/api";

export const useRenderStore = create((set, get) => ({
  render: null,
  progress: 0,
  phase: null,
  status: "idle",
  outputPath: null,
  errorMessage: null,

  startRender: async (
    projectId,
    style,
    ratio = "source",
    customStyles = null,
  ) => {
    set({
      status: "rendering",
      progress: 0,
      phase: null,
      outputPath: null,
      errorMessage: null,
    });
    try {
      const render = await api.startRender(
        projectId,
        style,
        ratio,
        customStyles,
      );
      set({ render });
      return render;
    } catch (err) {
      set({
        status: "failed",
        progress: 0,
        phase: null,
        render: null,
        errorMessage: err?.message || "Could not start render",
      });
      return null;
    }
  },

  cancelRender: async () => {
    const { render } = get();
    if (render) {
      await api.cancelRender(render.id);
      set({ status: "idle", progress: 0, phase: null, render: null });
    }
  },

  handleProgress: (data) => {
    const { render } = get();
    if (data.renderId && render?.id && data.renderId !== render.id) {
      return;
    }
    if (data.stage === "rendering") {
      set({
        status: "rendering",
        progress: data.progress ?? 0,
        phase: data.phase ?? null,
      });
    } else if (data.stage === "done") {
      set({
        status: "done",
        progress: 100,
        phase: null,
        outputPath: data.outputPath,
      });
    } else if (data.stage === "cancelled") {
      set({
        status: "idle",
        progress: 0,
        phase: null,
        render: null,
        errorMessage: null,
      });
    } else if (data.stage === "failed") {
      set({
        status: "failed",
        phase: null,
        errorMessage: data.detail || "Render failed",
      });
    }
  },

  reset: () =>
    set({
      render: null,
      progress: 0,
      phase: null,
      status: "idle",
      outputPath: null,
      errorMessage: null,
    }),
}));
