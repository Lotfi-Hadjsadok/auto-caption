import React from "react";
import { DEFAULT_CAPTION_STYLES, getFontFamilyCss, contrastColor, getActiveWordIndex } from "../../lib/captionStyleUtils";

export default function BoldCaption({ segment, currentTime, direction, customStyles = {} }) {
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
      className="flex flex-wrap justify-center items-center px-2 gap-1.5"
      style={{ direction, unicodeBidi: "plaintext" }}
    >
      {segment.words.map((word, index) => {
        const isActive = index === activeIdx;
        const isHighlight = word.highlight && !isActive;

        return (
          <span
            key={index}
            className="inline-block font-black uppercase tracking-wide rounded-md px-2 py-0.5 border transition-all duration-75"
            style={{
              fontSize,
              fontFamily: fontFamilyCss,
              ...(isActive
                ? {
                    background: primaryColor,
                    color: activeTextColor,
                    borderColor: primaryColor,
                    transform: "scale(1.1)",
                    textShadow: "none",
                  }
                : isHighlight
                  ? {
                      color: highlightColor,
                      borderColor: `${highlightColor}80`,
                      background: `${highlightColor}26`,
                      textShadow: "1px 1px 5px rgba(0,0,0,0.8)",
                    }
                  : {
                      color: textColor,
                      borderColor: `${textColor}33`,
                      background: `${textColor}1a`,
                      textShadow: "1px 1px 5px rgba(0,0,0,0.8)",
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
