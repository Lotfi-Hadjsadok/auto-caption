import React from "react";
import { chunkWords } from "./chunkWords";
import { resolveRemotionCaptionStylesWithSource } from "../../lib/captionStyleRemotion.js";

const OUTLINE = "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000";

export default function MemeCaption({
  segment,
  direction,
  customStyles = {},
  compositionWidth = 1080,
  compositionHeight = 1920,
  outputFrameWidth,
  outputFrameHeight,
  styleKey = "meme",
}) {
  const lines = chunkWords(segment.words, 4);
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
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        padding: "0 8px",
        direction,
        unicodeBidi: "plaintext",
      }}
    >
      {lines.map((line, i) => (
        <p
          key={i}
          style={{
            fontFamily: S.fontFamily,
            fontSize: S.fontSize,
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            margin: 0,
            lineHeight: 1.1,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "0 8px",
            direction,
            unicodeBidi: "plaintext",
          }}
        >
          {line.map((w, j) => (
            <span
              key={j}
              style={{
                color: w.highlight ? S.highlightColor : S.textColor,
                textShadow: OUTLINE,
              }}
            >
              {w.word}
              {w.emoji ? ` ${w.emoji}` : ""}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
