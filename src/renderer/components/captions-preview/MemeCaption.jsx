import React from "react";
import { chunkWords } from "./chunkWords";
import { DEFAULT_CAPTION_STYLES, getFontFamilyCss } from "../../lib/captionStyleUtils";

export default function MemeCaption({ segment, direction, customStyles = {} }) {
  const {
    fontSize = DEFAULT_CAPTION_STYLES.fontSize,
    highlightColor = DEFAULT_CAPTION_STYLES.highlightColor,
    textColor = DEFAULT_CAPTION_STYLES.textColor,
    fontFamily = DEFAULT_CAPTION_STYLES.fontFamily,
  } = customStyles;

  const lines = chunkWords(segment.words, 4);
  const fontFamilyCss = getFontFamilyCss(fontFamily);
  const outline = `-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000`;

  return (
    <div
      className="flex flex-col items-center gap-1 px-2"
      style={{ direction, unicodeBidi: "plaintext" }}
    >
      {lines.map((line, lineIndex) => (
        <p
          key={lineIndex}
          className="font-black uppercase tracking-wider m-0 flex flex-wrap justify-center gap-x-2"
          style={{
            fontSize,
            fontFamily: fontFamilyCss,
            lineHeight: 1.1,
            direction,
            unicodeBidi: "plaintext",
          }}
        >
          {line.map((word, wordIndex) => (
            <span
              key={wordIndex}
              style={{
                color: word.highlight ? highlightColor : textColor,
                textShadow: outline,
              }}
            >
              {word.word}
              {word.emoji ? ` ${word.emoji}` : ""}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
