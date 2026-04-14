import React from 'react';
import { AbsoluteFill, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion';
import { captionTextDirection } from '../../src/lib/captionDirection.js';
import { LoadGoogleFont } from '../components/LoadGoogleFont.jsx';
import { TikTokStyle } from './captions/TikTokStyle';
import { PodcastStyle } from './captions/PodcastStyle';
import { MemeStyle } from './captions/MemeStyle';
import { NeonStyle } from './captions/NeonStyle';
import { BoldStyle } from './captions/BoldStyle';

const STYLE_MAP = {
  tiktok: TikTokStyle,
  podcast: PodcastStyle,
  meme: MemeStyle,
  neon: NeonStyle,
  bold: BoldStyle,
};

export function CaptionedVideo({ videoSrc, captions, style, customStyles }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  const StyleComponent = STYLE_MAP[style] || STYLE_MAP.tiktok;
  const overlayDirection = captionTextDirection(captions?.language);

  const activeSegment = captions?.segments?.find(
    (s) => currentTime >= s.start && currentTime <= s.end + 0.02,
  );

  const fontId = customStyles?.fontFamily;

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <LoadGoogleFont fontFamilyId={fontId} />
      <OffthreadVideo
        src={videoSrc}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
        }}
      />
      {activeSegment && (
        <AbsoluteFill style={{ pointerEvents: 'none' }}>
          <StyleComponent
            segment={activeSegment}
            direction={overlayDirection}
            styleKey={style}
            customStyles={customStyles}
          />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}
