import React, { useLayoutEffect, useRef, useState } from "react";
import { captionTextDirection } from "../../lib/captionDirection.js";
import { useEditorStore } from "../store/useEditorStore";
import ViralCaption from "./captions-preview/ViralCaption";
import SubtitleCaption from "./captions-preview/SubtitleCaption";
import BoldCaption from "./captions-preview/BoldCaption";
import NeonCaption from "./captions-preview/NeonCaption";
import MemeCaption from "./captions-preview/MemeCaption";

/** Hard minimum — keep all content inside this to avoid crop on most devices. */
const SAFE_ZONE = 5;
/** Stricter margin — recommended for text and logos (title-safe style). */
const RECOMMENDED_ZONE = 10;
/** Top strip where platform UI (likes, profile, etc.) usually sits — avoid primary text here. */
const TOP_UI_ZONE = 14;
/** Vertical range where short-form captions are usually placed (center of band ~75%). */
const CAPTION_BAND = { top: 58, bottom: 94 };

export default function CaptionPreview({
  captions,
  currentTime,
  style,
  language,
  /** Export pixel size (chosen frame). When set, font is resolved at this output then scaled into the preview box. */
  outputFrameWidth,
  outputFrameHeight,
}) {
  const captionCustomStyles = useEditorStore((s) => s.captionCustomStyles);
  const setCaptionCustomStyles = useEditorStore((s) => s.setCaptionCustomStyles);

  const containerRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [frameSize, setFrameSize] = useState({ w: 1080, h: 1920 });

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setFrameSize({
        w: Math.max(2, Math.round(r.width)),
        h: Math.max(2, Math.round(r.height)),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const position = captionCustomStyles.captionPosition ?? { x: 50, y: 85 };

  const activeSegment = captions.find((caption, idx) => {
    const isLast = idx === captions.length - 1;
    const inRange = currentTime >= caption.startTime && currentTime < caption.endTime;
    const onLastEdge = isLast && currentTime === caption.endTime;
    return inRange || onLastEdge;
  });

  if (!activeSegment) return null;

  const direction = captionTextDirection(language);

  const styleKey =
    style === "podcast" || style === "bold" || style === "neon" || style === "meme"
      ? style
      : "tiktok";
  const sharedProps = {
    segment: activeSegment,
    currentTime,
    direction,
    customStyles: captionCustomStyles,
    compositionWidth: frameSize.w,
    compositionHeight: frameSize.h,
    outputFrameWidth,
    outputFrameHeight,
    styleKey,
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  const handleMouseDown = (e) => {
    e.preventDefault();
    if (!containerRef.current) return;
    setIsDragging(true);

    const handleMouseMove = (ev) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = clamp(((ev.clientX - rect.left) / rect.width) * 100, SAFE_ZONE, 100 - SAFE_ZONE);
      const y = clamp(((ev.clientY - rect.top) / rect.height) * 100, SAFE_ZONE, 100 - SAFE_ZONE);
      setCaptionCustomStyles({ captionPosition: { x, y } });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
  };

  return (
    <div ref={containerRef} className="absolute inset-0 z-10 pointer-events-none">
      {/* Safe zone overlay — visible only while dragging */}
      {isDragging && (
        <>
          {/* Dim outside minimum safe (5%) */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute inset-0 bg-black/25" />
            <div
              className="absolute bg-transparent"
              style={{
                top: `${SAFE_ZONE}%`,
                left: `${SAFE_ZONE}%`,
                right: `${SAFE_ZONE}%`,
                bottom: `${SAFE_ZONE}%`,
                boxShadow: "0 0 0 9999px rgba(0,0,0,0.35)",
              }}
            />
          </div>

          {/* Softer tint between min-safe (5%) and recommended (10%) — “buffer” */}
          <div
            className="absolute pointer-events-none border border-white/[0.06]"
            style={{
              top: `${SAFE_ZONE}%`,
              left: `${SAFE_ZONE}%`,
              right: `${SAFE_ZONE}%`,
              bottom: `${SAFE_ZONE}%`,
              background:
                "linear-gradient(to bottom, rgba(255,255,255,0.03), transparent 12%, transparent 88%, rgba(255,255,255,0.03))",
            }}
          />

          {/* Top: platform UI / status — avoid primary captions */}
          <div
            className="absolute pointer-events-none border-b border-dashed border-amber-400/35"
            style={{
              top: 0,
              left: `${SAFE_ZONE}%`,
              right: `${SAFE_ZONE}%`,
              height: `${TOP_UI_ZONE}%`,
              background: "linear-gradient(to bottom, rgba(251,191,36,0.12), rgba(251,191,36,0.02))",
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{ top: "6px", left: "50%", transform: "translateX(-50%)" }}
          >
            <span className="text-[8px] font-semibold tracking-wide uppercase text-amber-200/85 bg-black/45 px-2 py-0.5 rounded-full backdrop-blur-sm">
              UI / status — avoid text
            </span>
          </div>

          {/* Bottom: typical short-form caption band */}
          <div
            className="absolute pointer-events-none border-y border-dashed border-emerald-400/40"
            style={{
              left: `${SAFE_ZONE}%`,
              right: `${SAFE_ZONE}%`,
              top: `${CAPTION_BAND.top}%`,
              bottom: `${100 - CAPTION_BAND.bottom}%`,
              background: "linear-gradient(to bottom, rgba(16,185,129,0.06), rgba(16,185,129,0.1), rgba(16,185,129,0.06))",
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{
              left: "50%",
              top: `${CAPTION_BAND.top + (CAPTION_BAND.bottom - CAPTION_BAND.top) / 2}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            <span className="text-[8px] font-semibold tracking-wide uppercase text-emerald-200/90 bg-black/45 px-2 py-0.5 rounded-full backdrop-blur-sm whitespace-nowrap">
              Typical caption area
            </span>
          </div>

          {/* Minimum safe (5%) */}
          <div
            className="absolute pointer-events-none rounded-sm border border-dashed border-white/55"
            style={{
              top: `${SAFE_ZONE}%`,
              left: `${SAFE_ZONE}%`,
              right: `${SAFE_ZONE}%`,
              bottom: `${SAFE_ZONE}%`,
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{ top: `calc(${SAFE_ZONE}% + 4px)`, left: `${SAFE_ZONE + 1}%` }}
          >
            <span className="text-[8px] font-semibold tracking-wide text-white/75 bg-black/55 px-1.5 py-0.5 rounded backdrop-blur-sm">
              Min safe · {SAFE_ZONE}%
            </span>
          </div>

          {/* Recommended (10%) — stricter title-safe style */}
          <div
            className="absolute pointer-events-none rounded-sm border border-dashed border-emerald-300/70"
            style={{
              top: `${RECOMMENDED_ZONE}%`,
              left: `${RECOMMENDED_ZONE}%`,
              right: `${RECOMMENDED_ZONE}%`,
              bottom: `${RECOMMENDED_ZONE}%`,
            }}
          />
          <div
            className="absolute pointer-events-none"
            style={{ top: `calc(${RECOMMENDED_ZONE}% + 4px)`, right: `${RECOMMENDED_ZONE + 1}%` }}
          >
            <span className="text-[8px] font-semibold tracking-wide text-emerald-100/90 bg-black/55 px-1.5 py-0.5 rounded backdrop-blur-sm">
              Recommended · {RECOMMENDED_ZONE}%
            </span>
          </div>

          {/* Crosshair at current caption anchor */}
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${position.x}%`,
              top: `${position.y}%`,
              transform: "translate(-50%, -50%)",
            }}
          >
            <div className="relative h-4 w-4">
              <div className="absolute top-1/2 left-0 right-0 h-px -translate-y-px bg-violet-400/80" />
              <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-px bg-violet-400/80" />
            </div>
          </div>
        </>
      )}

      {/* Draggable caption */}
      <div
        className="absolute pointer-events-auto select-none"
        style={{
          left: `${position.x}%`,
          top: `${position.y}%`,
          transform: "translate(-50%, -50%)",
          width: "90%",
          cursor: isDragging ? "grabbing" : "grab",
        }}
        onMouseDown={handleMouseDown}
      >
        {/* Hover / drag highlight ring */}
        <div
          className="absolute rounded-xl transition-all duration-150"
          style={{
            inset: "-6px",
            border: isDragging
              ? "1.5px solid rgba(139,92,246,0.7)"
              : "1.5px solid transparent",
            background: isDragging ? "rgba(139,92,246,0.08)" : "transparent",
            boxShadow: isDragging ? "0 0 0 3px rgba(139,92,246,0.15)" : "none",
          }}
        />
        {/* Drag handle pill — visible on hover */}
        <div
          className="absolute left-1/2 -translate-x-1/2 pointer-events-none transition-opacity duration-150"
          style={{
            top: "-18px",
            opacity: isDragging ? 1 : 0,
          }}
        >
          <div className="flex items-center gap-1 bg-violet-600/90 backdrop-blur-sm px-2 py-0.5 rounded-full shadow-lg">
            <svg width="10" height="10" viewBox="0 0 10 10" className="text-white/80" fill="currentColor">
              <circle cx="3" cy="3" r="1" /><circle cx="7" cy="3" r="1" />
              <circle cx="3" cy="7" r="1" /><circle cx="7" cy="7" r="1" />
            </svg>
            <span className="text-[8px] font-semibold text-white/90 tracking-wide">DRAG</span>
          </div>
        </div>

        <div className="pointer-events-none">
          {(style === "tiktok" || !style) && <ViralCaption {...sharedProps} />}
          {style === "podcast" && <SubtitleCaption {...sharedProps} />}
          {style === "bold" && <BoldCaption {...sharedProps} />}
          {style === "neon" && <NeonCaption {...sharedProps} />}
          {style === "meme" && <MemeCaption {...sharedProps} />}
        </div>
      </div>
    </div>
  );
}
