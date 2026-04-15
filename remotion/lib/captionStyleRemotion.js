import {
  DEFAULT_CAPTION_STYLES,
  contrastColor,
  getFontFamilyCss,
  scaledExportFontSize,
} from "../../src/renderer/lib/captionStyleUtils.js";

/** STYLE_EXPORT_BASE_FONT values are tuned for a 1080×1920 frame; scale type by output height so % of frame stays consistent across aspect ratios. */
const REFERENCE_EXPORT_HEIGHT = 1920;

/**
 * @param {Record<string, unknown> | null | undefined} customStyles
 * @param {string} styleKey
 * @param {number} [_compositionWidth] unused; kept for call-site compatibility
 * @param {number} [compositionHeight]
 */
export function resolveRemotionCaptionStyles(
  customStyles,
  styleKey,
  _compositionWidth = 1080,
  compositionHeight,
) {
  const merged = { ...DEFAULT_CAPTION_STYLES, ...(customStyles || {}) };
  const key = styleKey && typeof styleKey === "string" ? styleKey : "tiktok";
  const baseAtReference = scaledExportFontSize(merged.fontSize, key);
  const h =
    compositionHeight != null
      ? Math.max(
          240,
          Math.round(Number(compositionHeight) || REFERENCE_EXPORT_HEIGHT),
        )
      : REFERENCE_EXPORT_HEIGHT;
  const fontSize = Math.max(
    10,
    Math.round((baseAtReference * h) / REFERENCE_EXPORT_HEIGHT),
  );
  return {
    fontFamily: getFontFamilyCss(merged.fontFamily),
    fontSize,
    primaryColor: merged.primaryColor,
    highlightColor: merged.highlightColor,
    textColor: merged.textColor,
    activeTextColor: contrastColor(merged.primaryColor),
  };
}
