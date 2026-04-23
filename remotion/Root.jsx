import React from 'react';
import { Composition } from 'remotion';
import { CaptionedVideo } from './compositions/CaptionedVideo.jsx';

/** `??` does not replace NaN — must use Number.isFinite for Remotion metadata. */
function finiteOr(n, fallback) {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : fallback;
}

export const Root = () => (
  <Composition
    id="CaptionedVideo"
    component={CaptionedVideo}
    durationInFrames={900}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{
      videoSrc: '',
      captions: [],
      customStyles: {},
      selectedStyle: 'tiktok',
      language: 'en',
      captionPosition: { x: 50, y: 85 },
      durationInFrames: 900,
      fps: 30,
      videoWidth: 1080,
      videoHeight: 1920,
    }}
    calculateMetadata={({ props }) => ({
      durationInFrames: Math.max(1, Math.floor(finiteOr(props.durationInFrames, 900))),
      fps: finiteOr(props.fps, 30),
      width: Math.floor(finiteOr(props.videoWidth, 1080)),
      height: Math.floor(finiteOr(props.videoHeight, 1920)),
    })}
  />
);
