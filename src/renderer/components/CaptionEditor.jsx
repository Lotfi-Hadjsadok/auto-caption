import React, { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, arrayMove } from "@dnd-kit/sortable";
import { Plus, Trash2, Type } from "lucide-react";
import { useEditorStore } from "../store/useEditorStore";
import WordSortableRow from "./editor/WordSortableRow";
import CaptionTailDropZone from "./editor/CaptionTailDropZone";
import { captionTextDirection } from "../../lib/captionDirection.js";
import {
  wordDragId,
  parseWordDragId,
  parseGapDropId,
  parseTailDropId,
} from "../lib/captionDragIds.js";
import { packWordsInSpan } from "../lib/captionWordOps.js";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import CaptionGapDropZone from "./editor/CaptionGapDropZone";

function captionTextFromWords(words) {
  return words.map((w) => w.word).join(" ").trim();
}

/**
 * `language` should match the Editor “Video language” control and preview (`CaptionPreview`).
 * The zustand `captionLanguage` can lag behind after the user changes the dropdown.
 */
export default function CaptionEditor({
  language: languageProp,
  onSeek,
  currentTime = 0,
  videoDuration = 0,
}) {
  const {
    captions,
    loading,
    captionLanguage,
    selectedStyle,
    patchCaption,
    deleteCaption,
    createCaption,
    addWordToCaption,
  } = useEditorStore();

  const subtitleCentered = selectedStyle === "podcast";

  const [selectedCaptionId, setSelectedCaptionId] = useState(null);
  const [activeWord, setActiveWord] = useState(null);
  const [wordDrafts, setWordDrafts] = useState({});

  const direction = captionTextDirection(languageProp ?? captionLanguage);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
  );

  const sortableItemsByCaption = useMemo(() => {
    const map = {};
    for (const c of captions) {
      map[c.id] = c.words.map((_, i) => wordDragId(c.id, i));
    }
    return map;
  }, [captions]);

  const handleDragStart = ({ active }) => {
    const p = parseWordDragId(active.id);
    if (!p) return;
    const cap = captions.find((c) => c.id === p.captionId);
    const w = cap?.words[p.index];
    if (w) setActiveWord(w);
  };

  const handleDragCancel = () => {
    setActiveWord(null);
  };

  const handleDragEnd = async ({ active, over }) => {
    setActiveWord(null);
    if (!over) return;

    const a = parseWordDragId(active.id);
    if (!a) return;

    const sourceCap = captions.find((c) => c.id === a.captionId);
    if (!sourceCap) return;

    const overTailCaptionId = parseTailDropId(over.id);
    const overGap = parseGapDropId(over.id);
    const overParsed = parseWordDragId(over.id);

    let targetCaptionId = null;
    let insertIndex = 0;
    let dropOnTail = false;

    if (overTailCaptionId) {
      targetCaptionId = overTailCaptionId;
      const tc = captions.find((c) => c.id === targetCaptionId);
      if (!tc) return;
      insertIndex = tc.words.length;
      dropOnTail = true;
    } else if (overGap) {
      targetCaptionId = overGap.captionId;
      insertIndex = overGap.index;
    } else if (overParsed) {
      targetCaptionId = overParsed.captionId;
      insertIndex = overParsed.index;
    } else {
      return;
    }

    const targetCap = captions.find((c) => c.id === targetCaptionId);
    if (!targetCap) return;

    if (a.captionId === targetCaptionId) {
      const cap = sourceCap;
      const oldIndex = a.index;
      let newIndex = insertIndex;
      if (dropOnTail && overTailCaptionId === cap.id) {
        newIndex = Math.max(0, cap.words.length - 1);
      } else if (overParsed && overParsed.captionId === cap.id) {
        newIndex = overParsed.index;
      }
      if (oldIndex === newIndex) return;
      const newWords = arrayMove(cap.words, oldIndex, newIndex);
      const packed = packWordsInSpan(newWords, cap.startTime, cap.endTime);
      await patchCaption(cap.id, {
        words: packed,
        startTime: packed[0].start,
        endTime: packed[packed.length - 1].end,
        text: captionTextFromWords(packed),
      });
      return;
    }

    const moved = { ...sourceCap.words[a.index] };
    const sourceWords = sourceCap.words.filter((_, i) => i !== a.index);
    const targetWords = [...targetCap.words];
    let ti = insertIndex;
    if (dropOnTail) {
      ti = targetCap.words.length;
    } else if (overParsed) {
      ti = overParsed.index;
    }
    ti = Math.max(0, Math.min(ti, targetWords.length));
    targetWords.splice(ti, 0, moved);

    const packedTarget = packWordsInSpan(
      targetWords,
      targetCap.startTime,
      targetCap.endTime,
    );

    if (sourceWords.length === 0) {
      await deleteCaption(sourceCap.id);
    } else {
      const packedSource = packWordsInSpan(
        sourceWords,
        sourceCap.startTime,
        sourceCap.endTime,
      );
      await patchCaption(sourceCap.id, {
        words: packedSource,
        startTime: packedSource[0].start,
        endTime: packedSource[packedSource.length - 1].end,
        text: captionTextFromWords(packedSource),
      });
    }

    await patchCaption(targetCap.id, {
      words: packedTarget,
      startTime: packedTarget[0].start,
      endTime: packedTarget[packedTarget.length - 1].end,
      text: captionTextFromWords(packedTarget),
    });
  };

  const handleSeekToCaption = (caption) => {
    setSelectedCaptionId(caption.id);
    onSeek?.(caption.startTime);
  };

  const handleAddWordToCaption = async (e, captionId) => {
    e.stopPropagation();
    const draft = String(wordDrafts[captionId] || "").trim();
    const value = draft || "New";
    await addWordToCaption(captionId, value);
    setWordDrafts((prev) => ({ ...prev, [captionId]: "" }));
  };

  const handleDeleteWord = async (e, captionId, wordIdx) => {
    e.stopPropagation();
    const caption = captions.find((c) => c.id === captionId);
    if (!caption) return;
    const nextWords = caption.words.filter((_, idx) => idx !== wordIdx);
    if (nextWords.length === 0) {
      await deleteCaption(captionId);
      return;
    }
    const packed = packWordsInSpan(nextWords, caption.startTime, caption.endTime);
    await patchCaption(captionId, {
      words: packed,
      startTime: packed[0].start,
      endTime: packed[packed.length - 1].end,
      text: captionTextFromWords(packed),
    });
  };

  const handleRemoveCaption = async (e, captionId) => {
    e.stopPropagation();
    const ok = window.confirm("Remove this caption line?");
    if (!ok) return;
    setSelectedCaptionId((id) => (id === captionId ? null : id));
    await deleteCaption(captionId);
  };

  const handleAddCaption = async () => {
    const t =
      Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
    const maxStart =
      videoDuration > 0 ? Math.max(0, videoDuration - 0.5) : t;
    await createCaption(Math.min(t, maxStart));
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="animate-pulse text-[11px] text-white/40">Loading captions…</div>
      </div>
    );
  }

  if (!captions.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-1">
        <p className="text-center text-[11px] leading-snug text-white/30">
          No captions yet. Process the video or add a line.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 border-dashed border-white/15 bg-white/[0.02] text-[11px] text-white/70 hover:bg-white/[0.06] hover:text-white"
          onClick={handleAddCaption}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5 opacity-70" />
          Add at playhead
        </Button>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col gap-2 overflow-y-auto pb-1 pr-0.5 [scrollbar-width:thin]">
        {captions.map((caption) => {
          const isSelected = selectedCaptionId === caption.id;
          const isPlayhead =
            currentTime >= caption.startTime && currentTime < caption.endTime;
          const ids = sortableItemsByCaption[caption.id] ?? [];

          return (
            <div
              key={caption.id}
              className={cn(
                "group rounded-lg border bg-white/[0.03] p-2.5 text-left transition-all",
                isSelected && "border-violet-500/50 ring-1 ring-violet-500/30",
                !isSelected && "border-white/10 hover:border-white/18",
                isPlayhead && "bg-violet-500/[0.06]",
              )}
            >
              <div className="mb-1.5 flex items-start justify-between gap-1.5">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSeekToCaption(caption)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSeekToCaption(caption);
                    }
                  }}
                  className={cn(
                    "flex min-w-0 flex-1 cursor-pointer flex-col gap-0 rounded-md -m-0.5 p-0.5 text-left outline-none transition-colors",
                    "hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-violet-500/50",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-[10px] tabular-nums leading-tight tracking-tight",
                      isPlayhead ? "text-violet-300/90" : "text-white/35",
                    )}
                  >
                    {formatTime(caption.startTime)}–{formatTime(caption.endTime)}
                    <span className="ml-1.5 font-sans text-[9px] font-normal text-white/25">
                      {isPlayhead ? "· now" : "· jump"}
                    </span>
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-white/25 opacity-0 transition-opacity hover:bg-emerald-500/10 hover:text-emerald-300 focus:opacity-100 group-hover:opacity-100"
                  onClick={(e) => handleAddWordToCaption(e, caption.id)}
                  aria-label="Add word"
                >
                  <Type className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-white/25 opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-400 focus:opacity-100 group-hover:opacity-100"
                  onClick={(e) => handleRemoveCaption(e, caption.id)}
                  aria-label="Remove caption"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
              <div
                className={cn(
                  "flex flex-wrap items-start gap-0.5",
                  subtitleCentered && "justify-center",
                )}
                dir={direction}
                style={{
                  textAlign: subtitleCentered
                    ? "center"
                    : direction === "rtl"
                      ? "right"
                      : "left",
                  direction,
                  unicodeBidi: "plaintext",
                }}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <SortableContext items={ids}>
                  <CaptionGapDropZone
                    captionId={caption.id}
                    index={0}
                    compact
                    visible={Boolean(activeWord)}
                  />
                  {caption.words.map((word, i) => (
                    <React.Fragment key={wordDragId(caption.id, i)}>
                      <WordSortableRow
                        id={wordDragId(caption.id, i)}
                        word={word}
                        captionId={caption.id}
                        wordIdx={i}
                        onDeleteWord={handleDeleteWord}
                      />
                      <CaptionGapDropZone
                        captionId={caption.id}
                        index={i + 1}
                        compact
                        visible={Boolean(activeWord)}
                      />
                    </React.Fragment>
                  ))}
                </SortableContext>
                <CaptionTailDropZone
                  captionId={caption.id}
                  visible={Boolean(activeWord)}
                />
              </div>
            </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-full border-dashed border-white/15 bg-white/[0.02] text-[11px] text-white/70 hover:bg-white/[0.06] hover:text-white"
          onClick={handleAddCaption}
        >
          <Plus className="mr-1.5 h-3.5 w-3.5 opacity-70" />
          Add at playhead
        </Button>

        <p className="px-0.5 text-center text-[9px] leading-snug text-white/18">
          Drag words · click time to seek · click word to edit · right‑click highlight
        </p>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeWord ? (
          <div className="rounded-md border border-violet-500/40 bg-[#1a1a1a] px-2 py-1 shadow-xl">
            <span className="text-[13px] font-medium text-white/90">{activeWord.word}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}
