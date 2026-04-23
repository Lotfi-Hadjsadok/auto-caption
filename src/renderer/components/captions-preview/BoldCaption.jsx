import React from "react";
import { getActiveWordIndex } from "../../lib/captionStyleUtils";
import { resolveRemotionCaptionStylesWithSource } from "../../lib/captionStyleRemotion.js";

export default function BoldCaption({
  segment,
  currentTime,
  direction,
  customStyles = {},
  compositionWidth = 1080,
  compositionHeight = 1920,
  outputFrameWidth,
  outputFrameHeight,
  styleKey = "bold",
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
        gap: 6,
        padding: "0 8px",
        direction,
        unicodeBidi: "plaintext",
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        let bg = `${S.textColor}1a`;
        let color = S.textColor;
        let borderColor = `${S.textColor}33`;

        if (isActive) {
          bg = S.primaryColor;
          color = S.activeTextColor;
          borderColor = S.primaryColor;
        } else if (isHighlight) {
          bg = `${S.highlightColor}26`;
          color = S.highlightColor;
          borderColor = `${S.highlightColor}80`;
        }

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
              background: bg,
              border: `1px solid ${borderColor}`,
              borderRadius: 6,
              padding: "2px 8px",
              display: "inline-block",
              transform: isActive ? "scale(1.1)" : "scale(1)",
              textShadow: isActive ? "none" : "1px 1px 5px rgba(0,0,0,0.8)",
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
