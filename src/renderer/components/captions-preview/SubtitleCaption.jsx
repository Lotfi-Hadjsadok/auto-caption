import React from "react";
import { getActiveWordIndex, hexToRgba } from "../../lib/captionStyleUtils";
import { resolveRemotionCaptionStylesWithSource } from "../../lib/captionStyleRemotion.js";

export default function SubtitleCaption({
  segment,
  currentTime,
  direction,
  customStyles = {},
  compositionWidth = 1080,
  compositionHeight = 1920,
  outputFrameWidth,
  outputFrameHeight,
  styleKey = "podcast",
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
  const wordFontSize = Math.round(S.fontSize * 0.75);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        display: "flex",
        justifyContent: "center",
        padding: "0 8px",
        direction,
        unicodeBidi: "plaintext",
        textAlign: "center",
      }}
    >
      <div
        style={{
          background: "rgba(0,0,0,0.8)",
          backdropFilter: "blur(4px)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 16,
          padding: "10px 20px",
          maxWidth: "min(512px, 100%)",
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 8px",
          rowGap: 2,
          justifyContent: "center",
          alignContent: "center",
          direction,
          unicodeBidi: "plaintext",
          textAlign: "center",
        }}
      >
        {segment.words.map((word, i) => {
          const isActive = i === activeIdx;
          const isPast = !isActive && currentTime > word.end;
          return (
            <span
              key={i}
              style={{
                fontFamily: S.fontFamily,
                fontSize: wordFontSize,
                fontWeight: isActive ? 700 : 500,
                color: isActive ? S.primaryColor : isPast ? hexToRgba(S.textColor, 0.45) : S.textColor,
                lineHeight: 1.4,
              }}
            >
              {word.word}
            </span>
          );
        })}
      </div>
    </div>
  );
}
