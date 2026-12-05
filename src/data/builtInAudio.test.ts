import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COURSE_SLIDES } from './courseData';
import {
  BUILT_IN_AUDIO_PARTS,
  BUILT_IN_SLIDE_AUDIO_RANGES,
  BUILT_IN_TOTAL_DURATION_SEC,
  remapSegmentsToBuiltInAudio,
} from './builtInAudio';
import { groupCuesIntoSegments, parseSrt } from '../utils/srt';

test('covers all 48 slides with monotonic, non-overlapping ranges across Part 1 and Part 2', () => {
  assert.equal(COURSE_SLIDES.length, 48);

  let prevEnd = 0;
  for (let i = 0; i < COURSE_SLIDES.length; i++) {
    const slide = COURSE_SLIDES[i];
    const range = BUILT_IN_SLIDE_AUDIO_RANGES[slide.id];
    assert.ok(range, `Missing audio range for slide ${slide.id}`);
    assert.equal(range.part, i < 24 ? 1 : 2);
    assert.ok(
      range.startSec >= prevEnd - 0.001,
      `Slide ${slide.id} starts at ${range.startSec} before previous end ${prevEnd}`
    );
    assert.ok(
      range.endSec - range.startSec >= 5,
      `Slide ${slide.id} duration too short: ${range.endSec - range.startSec}s`
    );
    prevEnd = range.endSec;
  }

  assert.ok(Math.abs(prevEnd - BUILT_IN_TOTAL_DURATION_SEC) < 0.02);
});

test('remaps all 240 SRT cues onto the built-in voiceover timeline without changing any text', () => {
  const rawSrt = fs.readFileSync(
    'public/assets/aistudio/Python_kurs_subtitry_9b6dba23.srt',
    'utf8'
  );
  const parsedCues = parseSrt(rawSrt);
  const rawSegments = groupCuesIntoSegments(parsedCues);
  assert.equal(rawSegments.length, 48);

  const remapped = remapSegmentsToBuiltInAudio(rawSegments, COURSE_SLIDES);
  assert.equal(remapped.segments.length, 48);
  assert.equal(remapped.cues.length, parsedCues.length);
  assert.ok(Math.abs(remapped.totalDurationSec - BUILT_IN_TOTAL_DURATION_SEC) < 0.05);

  for (let i = 0; i < parsedCues.length; i++) {
    assert.equal(remapped.cues[i].id, parsedCues[i].id);
    assert.equal(remapped.cues[i].text, parsedCues[i].text);
    assert.ok(remapped.cues[i].endSec > remapped.cues[i].startSec);
  }

  // Spot-check Part 2 slide `func-4` (8.4 Робот) falls cleanly inside Part 2 offset
  const func4Idx = COURSE_SLIDES.findIndex((s) => s.id === 'func-4');
  const func4Seg = remapped.segments[func4Idx];
  const expectedPart2Offset =
    BUILT_IN_AUDIO_PARTS.part1DurationSec + BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec;
  assert.ok(func4Seg.startSec > expectedPart2Offset + 220);
  assert.ok(func4Seg.endSec > func4Seg.startSec + 15);
});
