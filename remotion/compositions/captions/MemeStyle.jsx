import React from 'react';
import { resolveRemotionCaptionStyles } from '../../lib/captionStyleRemotion.js';

const OUTLINE = '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 3px 0 #000';

export function MemeStyle({ segment, direction = 'ltr', styleKey = 'meme', customStyles }) {
  const lines = chunkWords(segment.words, 4);
  const S = resolveRemotionCaptionStyles(customStyles, styleKey);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 90,
        left: 0,
        right: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        padding: '0 40px',
        direction,
        unicodeBidi: 'plaintext',
      }}
    >
      {lines.map((line, i) => (
        <p
          key={i}
          style={{
            fontFamily: S.fontFamily,
            fontSize: S.fontSize,
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            margin: 0,
            lineHeight: 1.1,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '0 10px',
            direction,
            unicodeBidi: 'plaintext',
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
              {w.word}{w.emoji ? ` ${w.emoji}` : ''}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

function chunkWords(words, size) {
  const chunks = [];
  for (let i = 0; i < words.length; i += size) {
    chunks.push(words.slice(i, i + size));
  }
  return chunks;
}
