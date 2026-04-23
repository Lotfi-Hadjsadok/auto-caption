import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  OffthreadVideo,
  delayRender,
  continueRender,
} from 'remotion';
import { captionTextDirection } from '../../src/lib/captionDirection.js';
import { getGoogleFontSpec } from '../../src/renderer/lib/captionStyleUtils.js';
import ViralCaption from '../../src/renderer/components/captions-preview/ViralCaption.jsx';
import SubtitleCaption from '../../src/renderer/components/captions-preview/SubtitleCaption.jsx';
import BoldCaption from '../../src/renderer/components/captions-preview/BoldCaption.jsx';
import NeonCaption from '../../src/renderer/components/captions-preview/NeonCaption.jsx';
import MemeCaption from '../../src/renderer/components/captions-preview/MemeCaption.jsx';

const FONT_DELAY_MS = 120_000;

function useGoogleFont(fontFamilyId) {
  const [handle] = useState(() =>
    delayRender(`Loading font: ${fontFamilyId ?? 'default'}`, {
      timeoutInMilliseconds: FONT_DELAY_MS,
    }),
  );

  useEffect(() => {
    const spec = getGoogleFontSpec(fontFamilyId);
    if (!spec) {
      continueRender(handle);
      return;
    }
    const existing = document.querySelector(`link[data-gf="${spec}"]`);
    if (existing) {
      continueRender(handle);
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.setAttribute('data-gf', spec);
    link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
    link.addEventListener('load', () => continueRender(handle));
    link.addEventListener('error', () => continueRender(handle));
    document.head.appendChild(link);
  }, []);
}

export const CaptionedVideo = ({
  videoSrc,
  captions = [],
  customStyles = {},
  selectedStyle = 'tiktok',
  language = 'en',
  captionPosition = { x: 50, y: 85 },
  videoWidth: propsVideoWidth,
  videoHeight: propsVideoHeight,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const compositionWidth =
    typeof propsVideoWidth === 'number' &&
    Number.isFinite(propsVideoWidth) &&
    propsVideoWidth > 0
      ? Math.floor(propsVideoWidth)
      : width;
  const compositionHeight =
    typeof propsVideoHeight === 'number' &&
    Number.isFinite(propsVideoHeight) &&
    propsVideoHeight > 0
      ? Math.floor(propsVideoHeight)
      : height;
  const currentTime = frame / fps;

  useGoogleFont(customStyles.fontFamily ?? 'default');

  const activeSegment = captions.find((caption, idx) => {
    const isLast = idx === captions.length - 1;
    const start = caption.start ?? caption.startTime ?? 0;
    const end = caption.end ?? caption.endTime ?? 0;
    const inRange = currentTime >= start && currentTime < end;
    const onLastEdge = isLast && currentTime === end;
    return inRange || onLastEdge;
  });

  const direction = captionTextDirection(language);

  const styleKey =
    selectedStyle === 'podcast' || selectedStyle === 'bold' ||
    selectedStyle === 'neon' || selectedStyle === 'meme'
      ? selectedStyle
      : 'tiktok';

  const sharedProps = {
    segment: activeSegment,
    currentTime,
    direction,
    customStyles,
    compositionWidth,
    compositionHeight,
    styleKey,
  };

  return (
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      <OffthreadVideo
        src={videoSrc}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
        volume={1}
        delayRenderTimeoutInMilliseconds={600_000}
      />
      {activeSegment && (
        <div
          style={{
            position: 'absolute',
            left: `${captionPosition.x}%`,
            top: `${captionPosition.y}%`,
            transform: 'translate(-50%, -50%)',
            width: '90%',
          }}
        >
          {(selectedStyle === 'tiktok' || !selectedStyle) && <ViralCaption {...sharedProps} />}
          {selectedStyle === 'podcast' && <SubtitleCaption {...sharedProps} />}
          {selectedStyle === 'bold' && <BoldCaption {...sharedProps} />}
          {selectedStyle === 'neon' && <NeonCaption {...sharedProps} />}
          {selectedStyle === 'meme' && <MemeCaption {...sharedProps} />}
        </div>
      )}
    </AbsoluteFill>
  );
};
