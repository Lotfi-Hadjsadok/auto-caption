import fs from "fs";

const LANGUAGE_ALIASES = {
  arabic: "ar",
  farsi: "fa",
  persian: "fa",
  hebrew: "he",
  urdu: "ur",
  english: "en",
  spanish: "es",
  french: "fr",
  german: "de",
  portuguese: "pt",
  italian: "it",
  dutch: "nl",
  japanese: "ja",
  korean: "ko",
  chinese: "zh",
  russian: "ru",
  polish: "pl",
  turkish: "tr",
  ukrainian: "uk",
  hindi: "hi",
  swedish: "sv",
  norwegian: "no",
  danish: "da",
  finnish: "fi",
  indonesian: "id",
};

export function normalizeCaptionLanguage(language) {
  if (!language) return "en";
  const lower = String(language).trim().toLowerCase();
  if (LANGUAGE_ALIASES[lower]) return LANGUAGE_ALIASES[lower];
  if (lower.includes("-")) return lower.split("-")[0];
  return lower;
}

function groupIntoSegments(words) {
  const segments = [];
  let current = [];

  for (const word of words) {
    current.push(word);
    const duration = word.end - current[0].start;
    if (current.length >= 5 || duration >= 2.2) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);
  return segments;
}

function enrichSegmentsLocal(segments) {
  return segments.map((seg) =>
    seg.map((w) => ({
      word: w.word,
      start: w.start,
      end: w.end,
      highlight: false,
      emoji: null,
    })),
  );
}

export async function buildCaptionsFromTranscript(transcript) {
  const words = transcript.words || [];

  if (!words.length) {
    const segments = (transcript.segments || []).map((seg, i) => ({
      id: i,
      start: seg.start,
      end: seg.end,
      text: seg.text.trim(),
      words: seg.text
        .trim()
        .split(/\s+/)
        .map((word, j) => {
          const t =
            seg.start +
            (j / seg.text.trim().split(/\s+/).length) * (seg.end - seg.start);
          return { word, start: t, end: t + 0.3, highlight: false };
        }),
    }));
    return {
      version: 1,
      language: normalizeCaptionLanguage(transcript.language),
      duration: transcript.duration || 0,
      segments,
    };
  }

  const grouped = groupIntoSegments(words);
  const enriched = enrichSegmentsLocal(grouped);

  const segments = enriched.map((seg, i) => ({
    id: i,
    start: seg[0].start,
    end: seg[seg.length - 1].end,
    text: seg
      .map((w) => w.word)
      .join(" ")
      .trim(),
    words: seg.map((w) => ({
      word: w.word,
      start: w.start,
      end: w.end,
      highlight: w.highlight || false,
      emoji: w.emoji || null,
    })),
  }));

  return {
    version: 1,
    language: normalizeCaptionLanguage(transcript.language),
    duration: transcript.duration || 0,
    segments,
  };
}

export function saveCaptionsFile(filePath, captions) {
  fs.writeFileSync(filePath, JSON.stringify(captions, null, 2), "utf-8");
}

export function loadCaptionsFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

/**
 * Rebuild the Remotion captions.json payload from DB rows so the file stays in sync
 * with edits (render pipeline reads captionsPath, not the DB).
 */
export function buildCaptionsPayloadFromDb(project, captionRows) {
  const segments = captionRows.map((row, i) => {
    const words =
      typeof row.words === "string" ? JSON.parse(row.words) : row.words;
    const text = words
      .map((w) => w.word)
      .join(" ")
      .trim();
    return {
      id: i,
      start: row.startTime,
      end: row.endTime,
      text,
      words,
    };
  });

  let version = 1;
  /** Prefer project video language so export/remotion RTL matches the editor language. */
  const projectLang = project.captionLanguage
    ? normalizeCaptionLanguage(project.captionLanguage)
    : null;
  let language = projectLang ?? "en";
  let duration = project.duration ?? 0;

  if (project.captionsPath && fs.existsSync(project.captionsPath)) {
    try {
      const existing = JSON.parse(
        fs.readFileSync(project.captionsPath, "utf-8"),
      );
      version = existing.version ?? version;
      const fileLang = existing.language
        ? normalizeCaptionLanguage(existing.language)
        : null;
      language = projectLang ?? fileLang ?? language;
      duration = existing.duration ?? duration;
    } catch {
      // keep defaults
    }
  }

  return {
    version,
    language: normalizeCaptionLanguage(language),
    duration,
    segments,
  };
}
