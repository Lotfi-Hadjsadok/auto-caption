import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import WordChip from "./WordChip";

export default function WordSortableRow({
  id,
  word,
  captionId,
  wordIdx,
  onDeleteWord,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group/word-row flex items-center gap-0.5 rounded-md",
        isDragging && "opacity-50",
      )}
    >
      <div
        className="touch-none cursor-grab active:cursor-grabbing rounded px-0.5"
        {...listeners}
        {...attributes}
        aria-label="Drag to reorder or move to another line"
      >
        <WordChip word={word} captionId={captionId} wordIdx={wordIdx} />
      </div>
      <button
        type="button"
        className={cn(
          "shrink-0 rounded p-0.5 text-white/25 transition-all hover:bg-red-500/10 hover:text-red-300",
          "opacity-0 group-hover/word-row:opacity-100 focus:opacity-100",
        )}
        onClick={(event) => onDeleteWord?.(event, captionId, wordIdx)}
        aria-label="Delete word"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
