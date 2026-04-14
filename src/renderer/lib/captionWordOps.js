/**
 * Repack word timings to fill [spanStart, spanEnd] while preserving relative durations.
 */
export function packWordsInSpan(words, spanStart, spanEnd) {
  if (words.length === 0) return [];
  const totalAvail = Math.max(0.05, spanEnd - spanStart);
  const weights = words.map((w) => Math.max(0.05, w.end - w.start));
  const sumW = weights.reduce((a, b) => a + b, 0);
  let t = spanStart;
  return words.map((w, i) => {
    const d =
      sumW > 0 ? (weights[i] / sumW) * totalAvail : totalAvail / words.length;
    const next = { ...w, start: t, end: t + d };
    t += d;
    return next;
  });
}

export function captionBoundsFromWords(words) {
  if (words.length === 0) return { start: 0, end: 0 };
  return {
    start: Math.min(...words.map((w) => w.start)),
    end: Math.max(...words.map((w) => w.end)),
  };
}
