import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { getActiveWordIndex } from '../../../src/lib/captionWordUtils.js';
import { hexToRgba } from '../../../src/renderer/lib/captionStyleUtils.js';
import { resolveRemotionCaptionStyles } from '../../lib/captionStyleRemotion.js';

export function PodcastStyle({ segment, direction = 'ltr', styleKey = 'podcast', customStyles }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const currentTime = frame / fps;

  const activeIdx = getActiveWordIndex(segment.words, currentTime, segment.end);
  const S = resolveRemotionCaptionStyles(customStyles, styleKey, width, height);
  const wordFontSize = Math.round(S.fontSize * 0.75);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        padding: '0 8px',
        direction,
        unicodeBidi: 'plaintext',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          background: 'rgba(0,0,0,0.78)',
          backdropFilter: 'blur(12px)',
          borderRadius: 16,
          padding: '14px 24px',
          maxWidth: 'min(760px, 100%)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0 8px',
          rowGap: 4,
          justifyContent: 'center',
          alignContent: 'center',
          direction,
          unicodeBidi: 'plaintext',
          textAlign: 'center',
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
                color: isActive ? S.primaryColor : isPast ? hexToRgba(S.textColor, 0.55) : S.textColor,
                lineHeight: 1.4,
                transition: 'color 0.08s ease',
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
