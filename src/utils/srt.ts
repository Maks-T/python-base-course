import type { SlideSegment, SubtitleCue } from '../types/course';

/**
 * Parses an SRT timestamp string (`HH:MM:SS,mmm` or `HH:MM:SS.mmm`) into seconds.
 */
export function parseSrtTimestamp(raw: string): number {
  const match = raw.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!match) {
    throw new Error(`Invalid SRT timestamp: "${raw}"`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const ms = Number(match[4]);
  return hours * 3600 + minutes * 60 + seconds + ms / 1000;
}

/**
 * Formats seconds into `MM:SS` (or `H:MM:SS` if >= 1 hour).
 */
export function formatTimecode(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Formats seconds into SRT timestamp `HH:MM:SS,mmm`.
 */
export function formatSrtTimestamp(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const totalMs = Math.round(clamped * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Parses raw SRT subtitle text into ordered SubtitleCue items.
 */
export function parseSrt(rawSrt: string): SubtitleCue[] {
  const normalized = rawSrt.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n\s*\n/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length < 3) continue;

    const id = Number(lines[0]);
    const timeMatch = lines[1].match(
      /^(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/
    );
    if (!Number.isFinite(id) || !timeMatch) continue;

    const startSec = parseSrtTimestamp(timeMatch[1]);
    const endSec = parseSrtTimestamp(timeMatch[2]);
    const text = lines.slice(2).join(' ').replace(/\s+/g, ' ').trim();

    cues.push({ id, startSec, endSec, text });
  }

  return cues;
}

/**
 * Groups consecutive SRT cues into slide narration segments based on inter-slide pause gap.
 * In this course SRT, pauses between slides are ~1.1s while intra-slide pauses are <= 0.35s.
 */
export function groupCuesIntoSegments(
  cues: SubtitleCue[],
  gapThresholdSec = 0.85
): SlideSegment[] {
  if (cues.length === 0) return [];

  const segments: SlideSegment[] = [];
  let currentCues: SubtitleCue[] = [cues[0]];

  for (let i = 1; i < cues.length; i++) {
    const prev = cues[i - 1];
    const curr = cues[i];
    const gap = curr.startSec - prev.endSec;

    if (gap >= gapThresholdSec) {
      segments.push(buildSegment(segments.length, currentCues));
      currentCues = [curr];
    } else {
      currentCues.push(curr);
    }
  }

  if (currentCues.length > 0) {
    segments.push(buildSegment(segments.length, currentCues));
  }

  return segments;
}

function buildSegment(segmentIndex: number, cues: SubtitleCue[]): SlideSegment {
  return {
    segmentIndex,
    startSec: cues[0].startSec,
    endSec: cues[cues.length - 1].endSec,
    cues,
    fullText: cues.map((c) => c.text).join(' '),
  };
}

/**
 * Finds the currently active subtitle cue for a given playback time (in seconds).
 * Returns null when playback is in a silent gap between cues.
 */
export function findActiveCue(
  cues: SubtitleCue[],
  timeSec: number
): SubtitleCue | null {
  if (cues.length === 0) return null;

  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (timeSec < cue.startSec) {
      hi = mid - 1;
    } else if (timeSec > cue.endSec) {
      lo = mid + 1;
    } else {
      return cue;
    }
  }
  return null;
}

/**
 * Finds the active slide segment index for a given playback time.
 * During gaps between segments, keeps the upcoming or current segment smoothly anchored.
 */
export function findSegmentIndexAtTime(
  segments: SlideSegment[],
  timeSec: number
): number {
  if (segments.length === 0) return 0;
  if (timeSec <= segments[0].startSec) return 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const nextSeg = segments[i + 1];
    if (!nextSeg) return i;
    // Switch slide right before the next slide starts (halfway through the 1.1s pause)
    const switchPoint = seg.endSec + (nextSeg.startSec - seg.endSec) * 0.5;
    if (timeSec < switchPoint) {
      return i;
    }
  }
  return segments.length - 1;
}

/**
 * Proportionally remaps a segment's original SRT cues onto the actual duration
 * of a newly synthesized TTS audio clip, preserving word pacing accurately.
 */
export function remapCuesToDuration(
  cues: SubtitleCue[],
  targetDurationSec: number,
  offsetSec = 0
): SubtitleCue[] {
  if (cues.length === 0 || targetDurationSec <= 0) return [];

  const origStart = cues[0].startSec;
  const origEnd = cues[cues.length - 1].endSec;
  const origSpan = Math.max(0.1, origEnd - origStart);
  const scale = targetDurationSec / origSpan;

  return cues.map((cue) => ({
    ...cue,
    startSec: offsetSec + (cue.startSec - origStart) * scale,
    endSec: offsetSec + (cue.endSec - origStart) * scale,
  }));
}

/**
 * Serializes cues back into valid SRT subtitle format for export.
 */
export function serializeSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
}

/**
 * Searches cues by case-insensitive substring match.
 */
export function searchSubtitles(
  cues: SubtitleCue[],
  query: string
): SubtitleCue[] {
  const cleaned = query.trim().toLowerCase();
  if (!cleaned) return cues;
  return cues.filter((cue) => cue.text.toLowerCase().includes(cleaned));
}
