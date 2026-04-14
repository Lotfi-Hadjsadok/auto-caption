import React from "react";
import { useDroppable } from "@dnd-kit/core";
import { cn } from "../../lib/utils";
import { tailDropId } from "../../lib/captionDragIds";

export default function CaptionTailDropZone({ captionId, visible = false }) {
  const { setNodeRef, isOver } = useDroppable({
    id: tailDropId(captionId),
    data: { type: "caption-tail", captionId },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-[28px] min-w-[22px] shrink-0 self-center rounded-full border transition-all duration-150",
        visible
          ? "opacity-100 scale-100 border-violet-300/35 bg-violet-400/15"
          : "opacity-0 scale-75 pointer-events-none border-transparent bg-transparent",
        isOver &&
          "border-violet-300/65 bg-violet-400/35 shadow-[0_0_0_2px_rgba(139,92,246,0.35),0_6px_16px_rgba(139,92,246,0.3)]",
      )}
      aria-hidden
    />
  );
}
