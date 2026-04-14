import {
  DEFAULT_CAPTION_STYLES,
  contrastColor,
  getFontFamilyCss,
  scaledExportFontSize,
} from "../../src/renderer/lib/captionStyleUtils.js";

/**
 * @param {Record<string, unknown> | null | undefined} customStyles
 * @param {string} styleKey
 */
export function resolveRemotionCaptionStyles(customStyles, styleKey) {
  const merged = { ...DEFAULT_CAPTION_STYLES, ...(customStyles || {}) };
  const key = styleKey && typeof styleKey === "string" ? styleKey : "tiktok";
  return {
    fontFamily: getFontFamilyCss(merged.fontFamily),
    fontSize: scaledExportFontSize(merged.fontSize, key),
    primaryColor: merged.primaryColor,
    highlightColor: merged.highlightColor,
    textColor: merged.textColor,
    activeTextColor: contrastColor(merged.primaryColor),
  };
}
