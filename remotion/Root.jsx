import React from 'react';
import { Composition, getInputProps } from 'remotion';
import { CaptionedVideo } from './compositions/CaptionedVideo';

export function Root() {
  const inputProps = getInputProps();
  const duration = inputProps?.captions?.duration || 60;
  const fps = 30;
  const durationInFrames = Math.max(1, Math.ceil(duration * fps));

  return (
    <Composition
      id="CaptionedVideo"
      component={CaptionedVideo}
      durationInFrames={durationInFrames}
      fps={fps}
      width={1080}
      height={1920}
      defaultProps={{
        videoSrc: '',
        captions: { segments: [], duration: 0, language: 'en', version: 1 },
        style: 'tiktok',
        customStyles: null,
        outputWidth: 1080,
        outputHeight: 1920,
      }}
      calculateMetadata={({ props }) => {
        const d = props.captions?.duration || 60;
        const w = Math.max(2, Math.round(Number(props.outputWidth)) || 1080);
        const h = Math.max(2, Math.round(Number(props.outputHeight)) || 1920);
        return {
          durationInFrames: Math.max(1, Math.ceil(d * fps)),
          width: w,
          height: h,
        };
      }}
    />
  );
}
