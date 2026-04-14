import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveWordIndex } from '../../../src/lib/captionWordUtils.js';
import { resolveRemotionCaptionStyles } from '../../lib/captionStyleRemotion.js';

export function BoldStyle({ segment, direction = 'ltr', styleKey = 'bold', customStyles }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.end);
  const S = resolveRemotionCaptionStyles(customStyles, styleKey);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 100,
        left: 0,
        right: 0,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '8px 10px',
        padding: '0 40px',
        direction,
        unicodeBidi: 'plaintext',
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        let bg = 'rgba(255,255,255,0.12)';
        let color = S.textColor;
        let border = '2px solid rgba(255,255,255,0.2)';

        if (isActive) {
          bg = S.primaryColor;
          color = S.activeTextColor;
          border = `2px solid ${S.primaryColor}`;
        } else if (isHighlight) {
          bg = `${S.highlightColor}33`;
          color = S.highlightColor;
          border = `2px solid ${S.highlightColor}99`;
        }

        return (
          <span
            key={i}
            style={{
              fontFamily: S.fontFamily,
              fontSize: S.fontSize,
              fontWeight: 900,
              textTransform: 'uppercase',
              letterSpacing: '0.02em',
              color,
              background: bg,
              border,
              borderRadius: 10,
              padding: '2px 14px',
              display: 'inline-block',
              transform: isActive ? 'scale(1.1)' : 'scale(1)',
              textShadow: isActive ? 'none' : '2px 2px 6px rgba(0,0,0,0.8)',
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
