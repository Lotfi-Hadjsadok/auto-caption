export function wordDragId(captionId, index) {
  return JSON.stringify({ c: captionId, i: index });
}

export function parseWordDragId(id) {
  try {
    const o = JSON.parse(String(id));
    if (o && typeof o.c === "string" && Number.isFinite(o.i)) {
      return { captionId: o.c, index: o.i };
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function tailDropId(captionId) {
  return `tail__${captionId}`;
}

export function parseTailDropId(id) {
  const s = String(id);
  const p = "tail__";
  if (!s.startsWith(p)) return null;
  return s.slice(p.length);
}

export function gapDropId(captionId, index) {
  return `gap__${captionId}__${index}`;
}

export function parseGapDropId(id) {
  const s = String(id);
  const p = "gap__";
  if (!s.startsWith(p)) return null;
  const rest = s.slice(p.length);
  const sep = "__";
  const at = rest.lastIndexOf(sep);
  if (at === -1) return null;
  const captionId = rest.slice(0, at);
  const index = Number(rest.slice(at + sep.length));
  if (!Number.isFinite(index)) return null;
  return { captionId, index };
}
