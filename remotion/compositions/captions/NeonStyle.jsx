import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveWordIndex } from '../../../src/lib/captionWordUtils.js';
import { resolveRemotionCaptionStyles } from '../../lib/captionStyleRemotion.js';

export function NeonStyle({ segment, direction = 'ltr', styleKey = 'neon', customStyles }) {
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
        gap: '0 12px',
        rowGap: 8,
        padding: '0 48px',
        direction,
        unicodeBidi: 'plaintext',
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        const color = isActive ? S.primaryColor : isHighlight ? S.highlightColor : S.textColor;
        const glow = isActive
          ? `0 0 8px ${S.primaryColor}, 0 0 20px ${S.primaryColor}, 0 0 40px ${S.highlightColor}`
          : isHighlight
            ? `0 0 6px ${S.highlightColor}, 0 0 18px ${S.highlightColor}`
            : '0 0 4px rgba(255,255,255,0.3)';

        return (
          <span
            key={i}
            style={{
              fontFamily: S.fontFamily,
              fontSize: S.fontSize,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color,
              textShadow: glow,
              transform: isActive ? 'scale(1.12)' : 'scale(1)',
              display: 'inline-block',
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
