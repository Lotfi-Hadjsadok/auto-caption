/**
 * Returns the index of the active word at currentTime, filling timing gaps between words.
 * A word is active from word.start until the next word's start (or segmentEndTime for the last word).
 * This prevents any time point within a segment from having no active word.
 */
export function getActiveWordIndex(words, currentTime, segmentEndTime) {
  for (let i = 0; i < words.length; i++) {
    const nextStart =
      i < words.length - 1 ? words[i + 1].start : segmentEndTime;
    if (currentTime >= words[i].start && currentTime < nextStart) {
      return i;
    }
  }
  return -1;
}
