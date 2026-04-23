import React, { useState } from "react";
import { useEditorStore } from "../store/useEditorStore";
import { FONT_FAMILIES, normalizeHexColor } from "../lib/captionStyleUtils";
import { cn } from "../lib/utils";

const COLOR_KEYS = [
  { key: "primaryColor", label: "Active" },
  { key: "highlightColor", label: "Highlight" },
  { key: "textColor", label: "Text" },
];

const SYSTEM_IDS = new Set(
  FONT_FAMILIES.filter((f) => !f.googleSpec).map((f) => f.id),
);

export default function CaptionStyleControls() {
  const captionCustomStyles = useEditorStore((s) => s.captionCustomStyles);
  const setCaptionCustomStyles = useEditorStore((s) => s.setCaptionCustomStyles);

  const { fontSize, fontFamily } = captionCustomStyles;
  const [hexDraft, setHexDraft] = useState({});

  const systemFonts = FONT_FAMILIES.filter((f) => SYSTEM_IDS.has(f.id));
  const googleFonts = FONT_FAMILIES.filter((f) => !SYSTEM_IDS.has(f.id));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs text-white/50 font-medium">Font size</label>
          <span className="text-xs font-mono text-white/60">{fontSize}px</span>
        </div>
        <input
          type="range"
          min={14}
          max={52}
          step={2}
          value={fontSize}
          onChange={(e) => setCaptionCustomStyles({ fontSize: Number(e.target.value) })}
          className="w-full h-1.5 rounded-full appearance-none bg-white/10 accent-violet-500 cursor-pointer"
        />
        <div className="flex justify-between mt-1">
          <span className="text-[9px] text-white/25">14</span>
          <span className="text-[9px] text-white/25">52</span>
        </div>
      </div>

      <div>
        <label className="text-xs text-white/50 font-medium mb-2 block">Font (Google Fonts &amp; system)</label>
        <select
          value={fontFamily}
          onChange={(e) => setCaptionCustomStyles({ fontFamily: e.target.value })}
          className="w-full rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors cursor-pointer"
        >
          <optgroup label="System">
            {systemFonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Google Fonts">
            {googleFonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </optgroup>
        </select>
        <p className="mt-1.5 text-[10px] text-white/35 leading-snug">
          Google fonts load when selected; preview uses the same family.
        </p>
      </div>

      <div>
        <label className="text-xs text-white/50 font-medium mb-2 block">Colors</label>
        <div className="grid grid-cols-1 gap-3">
          {COLOR_KEYS.map(({ key, label }) => {
            const hex = captionCustomStyles[key];
            const draft = hexDraft[key] !== undefined ? hexDraft[key] : hex;
            return (
              <div
                key={key}
                className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5"
              >
                <div className="relative h-10 w-10 flex-shrink-0 rounded-lg border border-white/15 overflow-hidden shadow-inner">
                  <div className="absolute inset-0" style={{ background: hex }} />
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => {
                      setCaptionCustomStyles({ [key]: e.target.value });
                      setHexDraft((d) => ({ ...d, [key]: undefined }));
                    }}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    aria-label={`${label} color picker`}
                  />
                </div>
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-white/70">{label}</span>
                  <input
                    type="text"
                    spellCheck={false}
                    value={draft}
                    onChange={(e) => setHexDraft((d) => ({ ...d, [key]: e.target.value }))}
                    onBlur={() => {
                      const normalized = normalizeHexColor(hexDraft[key] ?? hex);
                      setHexDraft((d) => ({ ...d, [key]: undefined }));
                      if (normalized) setCaptionCustomStyles({ [key]: normalized });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className={cn(
                      "w-full rounded-md border bg-black/40 px-2 py-1.5 font-mono text-xs text-white placeholder:text-white/25",
                      /^#[0-9A-Fa-f]{6}$/.test((hexDraft[key] ?? hex) || "")
                        ? "border-white/15"
                        : "border-amber-500/40",
                    )}
                    placeholder="#FACC15"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
