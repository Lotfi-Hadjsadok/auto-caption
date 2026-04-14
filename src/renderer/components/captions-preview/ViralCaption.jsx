import React from "react";
import { DEFAULT_CAPTION_STYLES, getFontFamilyCss, contrastColor, getActiveWordIndex } from "../../lib/captionStyleUtils";

export default function ViralCaption({ segment, currentTime, direction, customStyles = {} }) {
  const {
    fontSize = DEFAULT_CAPTION_STYLES.fontSize,
    primaryColor = DEFAULT_CAPTION_STYLES.primaryColor,
    highlightColor = DEFAULT_CAPTION_STYLES.highlightColor,
    textColor = DEFAULT_CAPTION_STYLES.textColor,
    fontFamily = DEFAULT_CAPTION_STYLES.fontFamily,
  } = customStyles;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.endTime);
  const fontFamilyCss = getFontFamilyCss(fontFamily);
  const activeTextColor = contrastColor(primaryColor);

  return (
    <div
      className="flex flex-wrap justify-center items-center px-2"
      style={{ gap: "0 10px", rowGap: 6, direction, unicodeBidi: "plaintext" }}
    >
      {segment.words.map((word, index) => {
        const isActive = index === activeIdx;
        const isHighlight = word.highlight && !isActive;

        return (
          <span
            key={index}
            className="inline-block font-black uppercase tracking-wide leading-tight transition-all duration-75"
            style={{
              fontSize,
              fontFamily: fontFamilyCss,
              ...(isActive
                ? {
                    background: primaryColor,
                    color: activeTextColor,
                    padding: "2px 10px",
                    borderRadius: 8,
                    transform: "scale(1.1)",
                    textShadow: "none",
                  }
                : isHighlight
                  ? {
                      color: highlightColor,
                      textShadow: "2px 2px 8px rgba(0,0,0,0.9)",
                    }
                  : {
                      color: textColor,
                      textShadow: "2px 2px 8px rgba(0,0,0,0.9)",
                    }),
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
