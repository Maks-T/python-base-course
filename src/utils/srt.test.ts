import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  findActiveCue,
  findSegmentIndexAtTime,
  formatSrtTimestamp,
  formatTimecode,
  groupCuesIntoSegments,
  parseSrt,
  parseSrtTimestamp,
  remapCuesToDuration,
  searchSubtitles,
  serializeSrt,
} from './srt';
import { COURSE_SLIDES } from '../data/courseData';

test('parses and formats timestamps accurately', () => {
  assert.equal(parseSrtTimestamp('00:00:00,500'), 0.5);
  assert.equal(parseSrtTimestamp('00:14:52,000'), 892);
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(65.9), '01:05');
  assert.equal(formatTimecode(892), '14:52');
  assert.equal(formatSrtTimestamp(892.25), '00:14:52,250');
});

test('parses the real attached course SRT file into 240 cues and 48 slide segments', () => {
  const srtPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Python_kurs_subtitry_9b6dba23.srt'
  );
  const raw = fs.readFileSync(srtPath, 'utf8');
  const cues = parseSrt(raw);

  assert.equal(cues.length, 240);
  assert.equal(cues[0].text, 'Привет!');
  assert.equal(cues[239].text, 'До встречи в следующем видео!');
  assert.equal(cues[239].endSec, 892);

  const segments = groupCuesIntoSegments(cues);
  assert.equal(segments.length, 48); // Intro + 46 slides + Outro
  assert.equal(COURSE_SLIDES.length, segments.length);
  COURSE_SLIDES.forEach((slide, idx) => {
    assert.equal(slide.segmentIndex, idx);
  });

  // Segment 0 is Intro (cues 1..10)
  assert.equal(segments[0].cues.length, 10);
  // Segment 1 is 1.1 (cues 11..16)
  assert.equal(segments[1].cues[0].id, 11);
  // Segment 47 is Outro (cues 235..240)
  assert.equal(segments[47].cues[0].id, 235);
  assert.equal(segments[47].cues.length, 6);
});

test('finds active cue and segment index at arbitrary timecodes', () => {
  const srtPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Python_kurs_subtitry_9b6dba23.srt'
  );
  const cues = parseSrt(fs.readFileSync(srtPath, 'utf8'));
  const segments = groupCuesIntoSegments(cues);

  const cueAt1s = findActiveCue(cues, 1.0);
  assert.equal(cueAt1s?.id, 1);

  const cueAtGap = findActiveCue(cues, 28.2);
  assert.equal(cueAtGap, null);

  assert.equal(findSegmentIndexAtTime(segments, 10), 0);
  assert.equal(findSegmentIndexAtTime(segments, 35), 1);
  assert.equal(findSegmentIndexAtTime(segments, 890), 47);
});

test('remaps segment cues proportionally to real TTS audio duration and serializes SRT', () => {
  const cues = [
    { id: 1, startSec: 10, endSec: 15, text: 'Первая фраза' },
    { id: 2, startSec: 15, endSec: 20, text: 'Вторая фраза' },
  ];
  const remapped = remapCuesToDuration(cues, 20, 5);
  assert.equal(remapped[0].startSec, 5);
  assert.equal(remapped[0].endSec, 15);
  assert.equal(remapped[1].startSec, 15);
  assert.equal(remapped[1].endSec, 25);

  const serialized = serializeSrt(remapped);
  assert.match(serialized, /00:00:05,000 --> 00:00:15,000/);
  assert.match(serialized, /Вторая фраза/);
});

test('searches subtitles case-insensitively', () => {
  const cues = [
    { id: 1, startSec: 0, endSec: 2, text: 'Получите IndentationError' },
    { id: 2, startSec: 3, endSec: 5, text: 'Цикл while с Роботом' },
  ];
  const matches = searchSubtitles(cues, 'indentationerror');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 1);
});
