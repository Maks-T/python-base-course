import { remapCuesToDuration } from '../utils/srt.ts';
import type {
  CourseSlide,
  SlideAudioRange,
  SlideSegment,
  SubtitleCue,
} from '../types/course';

/**
 * Built-in two-part Russian course voiceover WAV assets (24kHz, 16-bit mono PCM).
 * Part 1 covers slides 0..23 (`intro` through `loops-5`), duration 424.30s.
 * Part 2 covers slides 24..47 (`loops-6` through `outro`), duration 413.89s.
 */
export const BUILT_IN_AUDIO_PARTS = {
  part1Url: '/assets/aistudio/Generated_Audio_December_05__2026_-_3_02PM_f17552bf.wav',
  part2Url: '/assets/aistudio/Generated_Audio_December_05__2026_-_3_06PM_e10c6581.wav',
  part1DurationSec: 424.3,
  part2DurationSec: 413.89,
  gapBetweenPartsSec: 0.5,
  displayName: 'Готовая озвучка курса (ч. 1 + ч. 2)',
} as const;

export const BUILT_IN_TOTAL_DURATION_SEC =
  BUILT_IN_AUDIO_PARTS.part1DurationSec +
  BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec +
  BUILT_IN_AUDIO_PARTS.part2DurationSec;

/**
 * Exact silence-aligned slide start timestamps (in seconds) within Part 1 (slides 0..23).
 */
const PART1_SLIDE_STARTS: Array<[string, number]> = [
  ['intro', 0.0],
  ['basics-1', 23.81],
  ['basics-2', 42.35],
  ['basics-3', 59.44],
  ['basics-4', 75.25],
  ['basics-5', 93.6],
  ['types-1', 114.11],
  ['types-2', 130.9],
  ['types-3', 152.38],
  ['types-4', 170.74],
  ['types-5', 192.71],
  ['ops-1', 212.1],
  ['ops-2', 228.76],
  ['ops-3', 244.49],
  ['ops-4', 267.4],
  ['cond-1', 287.05],
  ['cond-2', 300.53],
  ['cond-3', 313.04],
  ['cond-4', 333.86],
  ['loops-1', 348.78],
  ['loops-2', 363.99],
  ['loops-3', 380.8],
  ['loops-4', 393.76],
  ['loops-5', 413.59],
];

/**
 * Exact silence-aligned slide start timestamps (in seconds) within Part 2 (slides 24..47).
 */
const PART2_SLIDE_STARTS: Array<[string, number]> = [
  ['loops-6', 0.0],
  ['loops-7', 11.61],
  ['lists-1', 32.8],
  ['lists-2', 45.55],
  ['lists-3', 67.2],
  ['lists-4', 83.88],
  ['lists-5', 106.08],
  ['tuples-1', 127.29],
  ['tuples-2', 143.59],
  ['tuples-3', 156.5],
  ['tuples-4', 170.44],
  ['func-1', 190.7],
  ['func-2', 202.9],
  ['func-3', 211.08],
  ['func-4', 222.66],
  ['func-5', 239.99],
  ['imports-1', 260.43],
  ['imports-2', 277.68],
  ['practice-1', 298.51],
  ['practice-2', 327.63],
  ['practice-3', 341.14],
  ['practice-4', 357.61],
  ['practice-5', 372.3],
  ['outro', 395.55],
];

function buildSlideRanges(): Record<string, SlideAudioRange> {
  const ranges: Record<string, SlideAudioRange> = {};
  const part2Offset =
    BUILT_IN_AUDIO_PARTS.part1DurationSec +
    BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec;

  for (let i = 0; i < PART1_SLIDE_STARTS.length; i++) {
    const [slideId, partStartSec] = PART1_SLIDE_STARTS[i];
    const partEndSec =
      i < PART1_SLIDE_STARTS.length - 1
        ? PART1_SLIDE_STARTS[i + 1][1]
        : BUILT_IN_AUDIO_PARTS.part1DurationSec;
    ranges[slideId] = {
      part: 1,
      partStartSec,
      partEndSec,
      startSec: partStartSec,
      endSec: partEndSec,
    };
  }

  for (let i = 0; i < PART2_SLIDE_STARTS.length; i++) {
    const [slideId, partStartSec] = PART2_SLIDE_STARTS[i];
    const partEndSec =
      i < PART2_SLIDE_STARTS.length - 1
        ? PART2_SLIDE_STARTS[i + 1][1]
        : BUILT_IN_AUDIO_PARTS.part2DurationSec;
    ranges[slideId] = {
      part: 2,
      partStartSec,
      partEndSec,
      startSec: +(part2Offset + partStartSec).toFixed(3),
      endSec: +(part2Offset + partEndSec).toFixed(3),
    };
  }

  return ranges;
}

export const BUILT_IN_SLIDE_AUDIO_RANGES: Record<string, SlideAudioRange> =
  buildSlideRanges();

/**
 * Remaps all parsed SRT segments and cues proportionally onto the exact
 * combined timeline of the built-in two-part voiceover without altering
 * any subtitle text or cue numbering.
 */
export function remapSegmentsToBuiltInAudio(
  rawSegments: SlideSegment[],
  slides: CourseSlide[],
  ranges: Record<string, SlideAudioRange> = BUILT_IN_SLIDE_AUDIO_RANGES
): {
  segments: SlideSegment[];
  cues: SubtitleCue[];
  totalDurationSec: number;
} {
  if (rawSegments.length === 0) {
    return {
      segments: [],
      cues: [],
      totalDurationSec: BUILT_IN_TOTAL_DURATION_SEC,
    };
  }

  const remappedSegments: SlideSegment[] = rawSegments.map((seg, idx) => {
    const slide = slides[idx];
    const range = slide ? ranges[slide.id] : undefined;
    if (!range) {
      return seg;
    }

    const durationSec = Math.max(0.5, range.endSec - range.startSec);
    // Leave tiny natural breathing margin inside the silence window
    const cuePad = Math.min(0.12, durationSec * 0.04);
    const remappedCues = remapCuesToDuration(
      seg.cues,
      Math.max(0.4, durationSec - cuePad * 2),
      range.startSec + cuePad
    );

    return {
      ...seg,
      startSec: range.startSec,
      endSec: range.endSec,
      cues: remappedCues,
    };
  });

  const remappedCues = remappedSegments.flatMap((s) => s.cues);
  const lastEnd =
    remappedSegments.length > 0
      ? remappedSegments[remappedSegments.length - 1].endSec
      : BUILT_IN_TOTAL_DURATION_SEC;

  return {
    segments: remappedSegments,
    cues: remappedCues,
    totalDurationSec: Math.max(lastEnd, BUILT_IN_TOTAL_DURATION_SEC),
  };
}
