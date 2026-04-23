import {
  DEFAULT_CAPTION_STYLES,
  contrastColor,
  getFontFamilyCss,
  scaledExportFontSize,
} from "./captionStyleUtils.js";

/** 1080×1920 short side — `STYLE_EXPORT_BASE_FONT` is tuned for this “class” of frame. */
const REFERENCE_MIN_SIDE = 1080;

/**
 * @param {Record<string, unknown> | null | undefined} customStyles
 * @param {string} styleKey
 * @param {number} [compositionWidth]
 * @param {number} [compositionHeight]
 */
export function resolveRemotionCaptionStyles(
  customStyles,
  styleKey,
  compositionWidth = 1080,
  compositionHeight,
) {
  const merged = { ...DEFAULT_CAPTION_STYLES, ...(customStyles || {}) };
  const key = styleKey && typeof styleKey === "string" ? styleKey : "tiktok";
  const rawSlider = Number(merged.fontSize);
  const sliderFontPx =
    Number.isFinite(rawSlider) && rawSlider > 0
      ? rawSlider
      : DEFAULT_CAPTION_STYLES.fontSize;
  const baseAtReference = scaledExportFontSize(sliderFontPx, key);
  const w = Math.max(
    2,
    Math.round(
      Number.isFinite(Number(compositionWidth)) && Number(compositionWidth) > 0
        ? Number(compositionWidth)
        : 1080,
    ),
  );
  const h =
    compositionHeight != null &&
    Number.isFinite(Number(compositionHeight)) &&
    Number(compositionHeight) > 0
      ? Math.max(2, Math.round(Number(compositionHeight)))
      : Math.max(2, Math.round((w * 16) / 9));
  const shortSide = Math.max(120, Math.min(w, h));
  const fontSize = Math.max(
    10,
    Math.round((baseAtReference * shortSide) / REFERENCE_MIN_SIDE),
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

/**
 * When {@link outputFrameWidth} / {@link outputFrameHeight} are set (export pixel
 * size), resolve typography at that output, then scale into the current surface
 * (preview CSS box or same-size Remotion frame) with the same factor as
 * object-fit: contain. Omit output frame to use {@link resolveRemotionCaptionStyles}
 * on the composition size only.
 */
export function resolveRemotionCaptionStylesWithSource(
  customStyles,
  styleKey,
  compositionWidth,
  compositionHeight,
  outputFrameWidth,
  outputFrameHeight,
) {
  const cw = Number(compositionWidth);
  const ch = Number(compositionHeight);
  const ow = Number(outputFrameWidth);
  const oh = Number(outputFrameHeight);
  const hasOutputFrame =
    Number.isFinite(ow) &&
    ow > 0 &&
    Number.isFinite(oh) &&
    oh > 0 &&
    Number.isFinite(cw) &&
    cw > 0 &&
    Number.isFinite(ch) &&
    ch > 0;
  if (!hasOutputFrame) {
    return resolveRemotionCaptionStyles(
      customStyles,
      styleKey,
      compositionWidth,
      compositionHeight,
    );
  }
  const exportSized = resolveRemotionCaptionStyles(
    customStyles,
    styleKey,
    ow,
    oh,
  );
  const k = Math.min(cw / ow, ch / oh);
  return {
    ...exportSized,
    fontSize: Math.max(8, Math.round(exportSized.fontSize * k)),
  };
}
