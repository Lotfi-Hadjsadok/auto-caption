import React from "react";
import { DEFAULT_CAPTION_STYLES, getFontFamilyCss, getActiveWordIndex } from "../../lib/captionStyleUtils";

export default function SubtitleCaption({ segment, currentTime, direction, customStyles = {} }) {
  const {
    fontSize = DEFAULT_CAPTION_STYLES.fontSize,
    primaryColor = DEFAULT_CAPTION_STYLES.primaryColor,
    textColor = DEFAULT_CAPTION_STYLES.textColor,
    fontFamily = DEFAULT_CAPTION_STYLES.fontFamily,
  } = customStyles;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.endTime);
  const fontFamilyCss = getFontFamilyCss(fontFamily);
  const subtitleSize = Math.round(fontSize * 0.75);

  return (
    <div
      className="flex w-full justify-center px-2"
      style={{ direction, unicodeBidi: "plaintext", textAlign: "center" }}
    >
      <div
        className="bg-black/80 backdrop-blur-sm px-5 py-2.5 rounded-2xl flex max-w-lg flex-wrap content-center justify-center gap-x-2 gap-y-0.5 border border-white/10"
        style={{ direction, unicodeBidi: "plaintext", textAlign: "center" }}
      >
        {segment.words.map((word, index) => {
          const isActive = index === activeIdx;
          const isPast = !isActive && currentTime > word.end;

          return (
            <span
              key={index}
              className="transition-colors duration-75"
              style={{
                fontSize: subtitleSize,
                fontFamily: fontFamilyCss,
                fontWeight: isActive ? 700 : 500,
                color: isActive ? primaryColor : isPast ? `${textColor}73` : textColor,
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
