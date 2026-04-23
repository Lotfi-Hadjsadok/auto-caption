/** @typedef {{ id: string, label: string, css: string, googleSpec?: string | null }} FontFamilyOption */

/** System / local stacks (no network). */
const SYSTEM_FONTS = [
  {
    id: "default",
    label: "System UI",
    css: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    googleSpec: null,
  },
  {
    id: "impact",
    label: "Impact",
    css: "Impact, Haettenschweiler, Arial Narrow, sans-serif",
    googleSpec: null,
  },
  {
    id: "serif",
    label: "Georgia",
    css: 'Georgia, "Times New Roman", Times, serif',
    googleSpec: null,
  },
  {
    id: "mono",
    label: "Courier",
    css: '"Courier New", Courier, monospace',
    googleSpec: null,
  },
];

/** Google Fonts — loaded on demand via stylesheet (see GoogleFontsLink & Remotion loader). */
const GOOGLE_FONTS = [
  {
    id: "gf-inter",
    label: "Inter",
    css: '"Inter", system-ui, sans-serif',
    googleSpec: "Inter:wght@400;600;700;800;900",
  },
  {
    id: "gf-poppins",
    label: "Poppins",
    css: '"Poppins", system-ui, sans-serif',
    googleSpec: "Poppins:wght@400;600;700;800;900",
  },
  {
    id: "gf-montserrat",
    label: "Montserrat",
    css: '"Montserrat", system-ui, sans-serif',
    googleSpec: "Montserrat:wght@400;600;700;800;900",
  },
  {
    id: "gf-oswald",
    label: "Oswald",
    css: '"Oswald", system-ui, sans-serif',
    googleSpec: "Oswald:wght@400;600;700",
  },
  {
    id: "gf-bebas",
    label: "Bebas Neue",
    css: '"Bebas Neue", Impact, sans-serif',
    googleSpec: "Bebas+Neue:wght@400",
  },
  {
    id: "gf-anton",
    label: "Anton",
    css: '"Anton", Impact, sans-serif',
    googleSpec: "Anton:wght@400",
  },
  {
    id: "gf-rubik",
    label: "Rubik",
    css: '"Rubik", system-ui, sans-serif',
    googleSpec: "Rubik:wght@400;600;700;800;900",
  },
  {
    id: "gf-nunito",
    label: "Nunito",
    css: '"Nunito", system-ui, sans-serif',
    googleSpec: "Nunito:wght@400;600;700;800;900",
  },
  {
    id: "gf-playfair",
    label: "Playfair Display",
    css: '"Playfair Display", Georgia, serif',
    googleSpec: "Playfair+Display:wght@400;600;700",
  },
  {
    id: "gf-merriweather",
    label: "Merriweather",
    css: '"Merriweather", Georgia, serif',
    googleSpec: "Merriweather:wght@400;700;900",
  },
  {
    id: "gf-noto-arabic",
    label: "Noto Naskh Arabic",
    css: '"Noto Naskh Arabic", serif',
    googleSpec: "Noto+Naskh+Arabic:wght@400;600;700",
  },
  {
    id: "gf-cairo",
    label: "Cairo",
    css: '"Cairo", system-ui, sans-serif',
    googleSpec: "Cairo:wght@400;600;700;800;900",
  },
  {
    id: "gf-tajawal",
    label: "Tajawal",
    css: '"Tajawal", system-ui, sans-serif',
    googleSpec: "Tajawal:wght@400;500;700;800;900",
  },
  {
    id: "gf-noto-hebrew",
    label: "Noto Sans Hebrew",
    css: '"Noto Sans Hebrew", sans-serif',
    googleSpec: "Noto+Sans+Hebrew:wght@400;600;700",
  },
];

/** All selectable families (system first, then Google). */
export const FONT_FAMILIES = [...SYSTEM_FONTS, ...GOOGLE_FONTS];

const FONT_BY_ID = Object.fromEntries(FONT_FAMILIES.map((f) => [f.id, f]));

export const DEFAULT_CAPTION_STYLES = {
  fontSize: 24,
  primaryColor: "#FACC15",
  highlightColor: "#FB923C",
  textColor: "#FFFFFF",
  fontFamily: "default",
  captionPosition: { x: 50, y: 85 },
};

/** Preview / editor baseline (px); Remotion export scales from this. */
export const PREVIEW_BASE_FONT_PX = DEFAULT_CAPTION_STYLES.fontSize;

/**
 * Default export font sizes (px) at the reference frame below. Caption scaling
 * uses min(width,height) so the same relative size holds for portrait, landscape,
 * and square outputs.
 */
export const STYLE_EXPORT_BASE_FONT = {
  tiktok: 54,
  podcast: 38,
  bold: 46,
  neon: 50,
  meme: 60,
};

/**
 * @param {number} customSize — slider value (px in preview)
 * @param {string} styleKey — tiktok | podcast | …
 */
export function scaledExportFontSize(customSize, styleKey) {
  const base =
    STYLE_EXPORT_BASE_FONT[styleKey] ?? STYLE_EXPORT_BASE_FONT.tiktok;
  const factor = customSize / PREVIEW_BASE_FONT_PX;
  return Math.max(14, Math.round(base * factor));
}

export function getFontFamilyCss(id) {
  return FONT_BY_ID[id]?.css ?? FONT_FAMILIES[0].css;
}

/** Query string value for fonts.googleapis.com/css2?family=… */
export function getGoogleFontSpec(id) {
  return FONT_BY_ID[id]?.googleSpec ?? null;
}

/** Returns #000 or #fff whichever contrasts better against a hex background */
export function contrastColor(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5
    ? "#000000"
    : "#FFFFFF";
}

/** #RRGGBB → rgba(r,g,b,a) */
export function hexToRgba(hex, alpha) {
  const h = String(hex || "#ffffff").replace("#", "");
  if (h.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Returns the index of the currently active word, filling timing gaps.
 * A word is active from word.start until the next word's start
 * (or segment.endTime for the last word), so no gap goes unhighlighted.
 */
export function getActiveWordIndex(words, currentTime, segmentEndTime) {
  for (let i = 0; i < words.length; i++) {
    const nextStart =
      i < words.length - 1 ? words[i + 1].start : segmentEndTime;
    if (currentTime >= words[i].start && currentTime < nextStart) {
      return i;
    }
  }
  return -1;
}

const HEX = /^#([0-9A-Fa-f]{6})$/;

export function normalizeHexColor(value) {
  const s = String(value ?? "").trim();
  if (HEX.test(s)) return s.slice(0, 7).toLowerCase();
  if (/^[0-9A-Fa-f]{6}$/.test(s)) return `#${s.toLowerCase()}`;
  return null;
}
