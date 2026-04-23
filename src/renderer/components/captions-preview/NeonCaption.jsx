import React from "react";
import { getActiveWordIndex } from "../../lib/captionStyleUtils";
import { resolveRemotionCaptionStylesWithSource } from "../../lib/captionStyleRemotion.js";

export default function NeonCaption({
  segment,
  currentTime,
  direction,
  customStyles = {},
  compositionWidth = 1080,
  compositionHeight = 1920,
  outputFrameWidth,
  outputFrameHeight,
  styleKey = "neon",
}) {
  const end = segment.endTime ?? segment.end;
  const activeIdx = getActiveWordIndex(segment.words, currentTime, end);
  const S = resolveRemotionCaptionStylesWithSource(
    customStyles,
    styleKey,
    compositionWidth,
    compositionHeight,
    outputFrameWidth,
    outputFrameHeight,
  );

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "0 12px",
        padding: "0 8px",
        direction,
        unicodeBidi: "plaintext",
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        const color = isActive
          ? S.primaryColor
          : isHighlight
            ? S.highlightColor
            : `${S.textColor}d9`;
        const glow = isActive
          ? `0 0 6px ${S.primaryColor}, 0 0 18px ${S.primaryColor}99, 0 0 36px ${S.primaryColor}55`
          : isHighlight
            ? `0 0 5px ${S.highlightColor}, 0 0 14px ${S.highlightColor}99`
            : `0 0 3px ${S.textColor}40`;

        return (
          <span
            key={i}
            style={{
              fontFamily: S.fontFamily,
              fontSize: S.fontSize,
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: "0.025em",
              color,
              textShadow: glow,
              transform: isActive ? "scale(1.1)" : "scale(1)",
              display: "inline-block",
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
