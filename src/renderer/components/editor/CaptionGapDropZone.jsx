import React from "react";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "../../lib/utils";
import { gapDropId } from "../../lib/captionDragIds";

export default function CaptionGapDropZone({
  captionId,
  index,
  compact = false,
  visible = false,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: gapDropId(captionId, index),
    data: { type: "caption-gap", captionId, index },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "shrink-0 rounded-full transition-all duration-150",
        compact ? "h-6 w-1.5 self-center" : "h-7 w-2 self-center",
        visible ? "opacity-100 scale-100" : "opacity-0 scale-75 pointer-events-none",
        isOver
          ? "bg-violet-400/85 shadow-[0_0_0_2px_rgba(139,92,246,0.4),0_6px_16px_rgba(139,92,246,0.35)]"
          : "bg-white/20",
      )}
      aria-hidden
    />
  );
}
