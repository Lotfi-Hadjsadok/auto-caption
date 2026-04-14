import React from "react";
import { DEFAULT_CAPTION_STYLES, getFontFamilyCss, getActiveWordIndex } from "../../lib/captionStyleUtils";

export default function NeonCaption({ segment, currentTime, direction, customStyles = {} }) {
  const {
    fontSize = DEFAULT_CAPTION_STYLES.fontSize,
    primaryColor = DEFAULT_CAPTION_STYLES.primaryColor,
    highlightColor = DEFAULT_CAPTION_STYLES.highlightColor,
    textColor = DEFAULT_CAPTION_STYLES.textColor,
    fontFamily = DEFAULT_CAPTION_STYLES.fontFamily,
  } = customStyles;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.endTime);
  const fontFamilyCss = getFontFamilyCss(fontFamily);

  return (
    <div
      className="flex flex-wrap justify-center items-center px-2"
      style={{ gap: "0 12px", direction, unicodeBidi: "plaintext" }}
    >
      {segment.words.map((word, index) => {
        const isActive = index === activeIdx;
        const isHighlight = word.highlight && !isActive;

        const color = isActive ? primaryColor : isHighlight ? highlightColor : `${textColor}d9`;
        const shadow = isActive
          ? `0 0 6px ${primaryColor}, 0 0 18px ${primaryColor}99, 0 0 36px ${primaryColor}55`
          : isHighlight
            ? `0 0 5px ${highlightColor}, 0 0 14px ${highlightColor}99`
            : `0 0 3px ${textColor}40`;

        return (
          <span
            key={index}
            className="inline-block font-black uppercase tracking-wide transition-all duration-75"
            style={{
              fontSize,
              fontFamily: fontFamilyCss,
              color,
              textShadow: shadow,
              transform: isActive ? "scale(1.1)" : "scale(1)",
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
