/**
 * CSS `direction` for caption overlays. Arabic and other RTL scripts need explicit rtl
 * so flex word order matches speech order.
 */
const RTL_BASE_LANGUAGES = new Set([
  "ar",
  "arabic",
  "fa",
  "farsi",
  "persian",
  "he",
  "hebrew",
  "ur",
  "urdu",
  "yi",
  "yiddish",
  "ps",
  "pashto",
  "sd",
  "sindhi",
  "ku",
  "kurdish",
  "ug",
  "uyghur",
]);

export function captionTextDirection(language) {
  if (language == null || language === "") return "ltr";
  const base = String(language).toLowerCase().split(/[-_]/)[0];
  if (RTL_BASE_LANGUAGES.has(base)) return "rtl";
  return "ltr";
}
