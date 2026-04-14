import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveWordIndex } from '../../../src/lib/captionWordUtils.js';
import { resolveRemotionCaptionStyles } from '../../lib/captionStyleRemotion.js';

export function TikTokStyle({ segment, direction = 'ltr', styleKey = 'tiktok', customStyles }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.end);
  const S = resolveRemotionCaptionStyles(customStyles, styleKey);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 110,
        left: 0,
        right: 0,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '0 10px',
        padding: '0 48px',
        rowGap: 8,
        direction,
        unicodeBidi: 'plaintext',
      }}
    >
      {segment.words.map((word, i) => {
        const isActive = i === activeIdx;
        const isHighlight = word.highlight && !isActive;

        return (
          <span
            key={i}
            style={{
              fontFamily: S.fontFamily,
              fontSize: S.fontSize,
              fontWeight: 900,
              textTransform: 'uppercase',
              letterSpacing: '0.03em',
              display: 'inline-block',
              lineHeight: 1.15,
              padding: isActive ? '2px 14px' : '2px 4px',
              borderRadius: 10,
              backgroundColor: isActive ? S.primaryColor : 'transparent',
              color: isActive ? S.activeTextColor : isHighlight ? S.highlightColor : S.textColor,
              transform: isActive ? 'scale(1.14)' : 'scale(1)',
              textShadow: isActive ? 'none' : '3px 3px 10px rgba(0,0,0,0.9)',
              transition: 'all 0.08s ease',
            }}
          >
            {word.word}
          </span>
        );
      })}
    </div>
  );
}
