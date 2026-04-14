import React, { useEffect, useState } from "react";
import { cn } from "../../lib/utils";
import { useEditorStore } from "../../store/useEditorStore";

export default function WordChip({ word, captionId, wordIdx }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(word.word);
  const updateWord = useEditorStore((state) => state.updateWord);

  useEffect(() => {
    setValue(word.word);
  }, [word.word, word.start, word.end, wordIdx]);

  const handleBlur = () => {
    setEditing(false);
    if (value !== word.word) {
      updateWord(captionId, wordIdx, { word: value });
    }
  };

  const toggleHighlight = (event) => {
    event.stopPropagation();
    updateWord(captionId, wordIdx, { highlight: !word.highlight });
  };

  if (editing) {
    return (
      <input
        className="inline min-w-[2rem] w-auto border-b border-violet-400 bg-transparent px-0.5 text-[13px] text-white outline-none"
        value={value}
        autoFocus
        onChange={(event) => setValue(event.target.value)}
        onBlur={handleBlur}
        onKeyDown={(event) => event.key === "Enter" && handleBlur()}
        style={{ width: `${Math.max(value.length, 2)}ch` }}
      />
    );
  }

  return (
    <span
      className={cn(
        "inline-block cursor-pointer rounded px-1 py-0.5 text-[13px] leading-tight transition-all",
        word.highlight
          ? "text-yellow-400 font-bold bg-yellow-400/10"
          : "text-white/80 hover:text-white hover:bg-white/10",
      )}
      onClick={() => setEditing(true)}
      onContextMenu={toggleHighlight}
      title="Click to edit - Right-click to toggle highlight"
    >
      {word.word}
      {word.emoji && <span className="ml-0.5">{word.emoji}</span>}
    </span>
  );
}
