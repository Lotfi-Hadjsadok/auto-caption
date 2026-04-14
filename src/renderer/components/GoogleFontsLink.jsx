import { useEffect } from "react";
import { getGoogleFontSpec } from "../lib/captionStyleUtils";

/** Injects a Google Fonts stylesheet when the selected font family needs it. */
export default function GoogleFontsLink({ fontFamilyId }) {
  const spec = fontFamilyId ? getGoogleFontSpec(fontFamilyId) : null;

  useEffect(() => {
    if (!spec) return;
    const id = `gf-${spec.replace(/[^a-z0-9]/gi, "")}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
    document.head.appendChild(link);
  }, [spec]);

  return null;
}
