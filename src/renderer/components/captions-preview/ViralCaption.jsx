import React from "react";
import { getActiveWordIndex } from "../../lib/captionStyleUtils";
import { resolveRemotionCaptionStylesWithSource } from "../../lib/captionStyleRemotion.js";

export default function ViralCaption({
  segment,
  currentTime,
  direction,
  customStyles = {},
  compositionWidth = 1080,
  compositionHeight = 1920,
  outputFrameWidth,
  outputFrameHeight,
  styleKey = "tiktok",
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
        gap: "0 10px",
        padding: "0 8px",
        rowGap: 6,
        direction,
        unicodeBidi: "plaintext",
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        return (
          <span
            key={i}
            style={{
              fontFamily: S.fontFamily,
              fontSize: S.fontSize,
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: "0.025em",
              display: "inline-block",
              lineHeight: 1.25,
              padding: isActive ? "2px 10px" : 0,
              borderRadius: 8,
              backgroundColor: isActive ? S.primaryColor : "transparent",
              color: isActive ? S.activeTextColor : isHighlight ? S.highlightColor : S.textColor,
              transform: isActive ? "scale(1.1)" : "scale(1)",
              textShadow: isActive ? "none" : "2px 2px 8px rgba(0,0,0,0.9)",
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
