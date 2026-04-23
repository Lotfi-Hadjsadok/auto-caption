/** Preset id: export / preview canvas matches the video file’s pixel size. */
export const OUTPUT_ASPECT_MATCH_ID = "match";

/**
 * Fixed output sizes (px). “Match video” uses the file’s intrinsic dimensions
 * from the player (see {@link getOutputPixelSize}).
 */
export const OUTPUT_ASPECT_PRESETS = [
  {
    id: OUTPUT_ASPECT_MATCH_ID,
    label: "Match video",
    width: null,
    height: null,
  },
  { id: "9:16-1080", label: "9 : 16 · 1080 × 1920", width: 1080, height: 1920 },
  { id: "16:9-1080", label: "16 : 9 · 1920 × 1080", width: 1920, height: 1080 },
  { id: "1:1-1080", label: "1 : 1 · 1080 × 1080", width: 1080, height: 1080 },
  { id: "4:5-1080", label: "4 : 5 · 1080 × 1350", width: 1080, height: 1350 },
  { id: "3:4-1080", label: "3 : 4 · 1080 × 1440", width: 1080, height: 1440 },
];

const PRESET_IDS = new Set(OUTPUT_ASPECT_PRESETS.map((p) => p.id));

export function normalizeOutputAspectPresetId(id) {
  return typeof id === "string" && PRESET_IDS.has(id)
    ? id
    : OUTPUT_ASPECT_MATCH_ID;
}

/**
 * @param {string} presetId
 * @param {number} intrinsicW — from HTMLVideoElement or 0 if unknown
 * @param {number} intrinsicH
 */
export function getOutputPixelSize(presetId, intrinsicW, intrinsicH) {
  const id = normalizeOutputAspectPresetId(presetId);
  const preset =
    OUTPUT_ASPECT_PRESETS.find((p) => p.id === id) ?? OUTPUT_ASPECT_PRESETS[0];
  if (
    preset.id === OUTPUT_ASPECT_MATCH_ID ||
    preset.width == null ||
    preset.height == null
  ) {
    const w =
      typeof intrinsicW === "number" &&
      Number.isFinite(intrinsicW) &&
      intrinsicW > 0
        ? Math.floor(intrinsicW)
        : 1080;
    const h =
      typeof intrinsicH === "number" &&
      Number.isFinite(intrinsicH) &&
      intrinsicH > 0
        ? Math.floor(intrinsicH)
        : 1920;
    return { width: w, height: h };
  }
  return { width: preset.width, height: preset.height };
}
