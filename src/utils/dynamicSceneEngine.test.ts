import assert from 'node:assert/strict';
import test from 'node:test';
import { COURSE_SLIDES } from '../data/courseData';
import { VIDEO_SCENES } from '../data/videoScenes';
import {
  computeActiveHighlight,
  computeCodeFontSizePx,
  computeCodeScrollOffset,
  computeRobotAnimationState,
  computeSlideTransitionX,
  computeTerminalState,
  computeTipBannerState,
  computeTypingState,
  computeZoomTransform,
} from './dynamicSceneEngine';

test('all 48 course slides have a matching dynamic video scene', () => {
  assert.equal(COURSE_SLIDES.length, 48);
  for (const slide of COURSE_SLIDES) {
    const scene = VIDEO_SCENES[slide.id];
    assert.ok(scene, `Missing VideoScene for slide ${slide.id}`);
    assert.equal(scene.slideId, slide.id);
    assert.ok(scene.cornerLabel.length > 0);
  }
});

test('verified Python 3.12 error messages match exact pre-recorded outputs', () => {
  const err23 = VIDEO_SCENES['types-3'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err23, /ValueError: invalid literal for int\(\) with base 10: 'abc'/);

  const err24 = VIDEO_SCENES['types-4'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err24, /TypeError: can only concatenate str \(not "int"\) to str/);

  const err33 = VIDEO_SCENES['ops-3'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err33, /SyntaxError: invalid syntax/);

  const err65 = VIDEO_SCENES['lists-5'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err65, /IndexError: list index out of range/);

  const err71 = VIDEO_SCENES['tuples-1'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err71, /TypeError: 'tuple' object does not support item assignment/);

  const err83 = VIDEO_SCENES['func-3'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err83, /NameError: name 'go' is not defined/);

  const err85 = VIDEO_SCENES['func-5'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(err85, /UnboundLocalError: cannot access local variable 'steps'/);

  const out91 = VIDEO_SCENES['imports-1'].terminal?.lines.map((l) => l.text).join('\n') ?? '';
  assert.match(out91, /4\.0/);
  assert.match(out91, /6/);
});

test('code font size at 1080p is at least 32px and long code scrolls cleanly', () => {
  assert.ok(computeCodeFontSizePx(1920, false) >= 32);
  assert.ok(computeCodeFontSizePx(1920, true) >= 32);
  assert.equal(computeCodeScrollOffset(10, 8, 12), 0);
  assert.equal(computeCodeScrollOffset(15, 14, 12), 3);
});

test('typing, highlight, zoom, terminal 80ms/line, robot 350ms/step, 4s tip, and 250ms transition behave deterministically', () => {
  const typingHalf = computeTypingState(['print("Привет!")', 'print(2)'], 0.2, 0.05, 0.35);
  assert.equal(typingHalf.isTyping, true);
  assert.ok(typingHalf.charsRevealed > 0);

  const typingDone = computeTypingState(['print("Привет!")', 'print(2)'], 0.4, 0.05, 0.35);
  assert.equal(typingDone.completed, true);
  assert.equal(typingDone.visibleLines.length, 2);

  const hl = computeActiveHighlight([{ startFrac: 0.3, endFrac: 0.6, lines: [2] }], 0.45);
  assert.ok(hl?.has(2));
  assert.equal(hl?.has(1), false);

  const zoom = computeZoomTransform(
    [{ startFrac: 0.2, endFrac: 0.6, scale: 1.25, focusX: 0.3, focusY: 0.3 }],
    0.4
  );
  assert.ok(zoom.scale > 1.2 && zoom.scale <= 1.251);

  const term = computeTerminalState(VIDEO_SCENES['basics-1'].terminal, 0.7, 15);
  assert.equal(term.visible, true);
  assert.equal(term.commandDone, true);
  assert.equal(term.revealedOutputCount, 2);

  const robot84 = computeRobotAnimationState('func-go-and-fill', 0.85, 20, 0.34);
  assert.ok(robot84);
  assert.ok(robot84.steps.length > 8);
  assert.ok(robot84.current.filled.length >= 4);

  const tipVisible = computeTipBannerState(VIDEO_SCENES['basics-1'].tip, 0.78, 18);
  assert.equal(tipVisible.visible, true);
  const tipAfter = computeTipBannerState(
    { label: 'Новичку', text: 'test', startFrac: 0.2, durationSec: 4 },
    0.8,
    20
  );
  assert.equal(tipAfter.visible, false);

  assert.ok(computeSlideTransitionX(0.05, 1920) > 0);
  assert.equal(computeSlideTransitionX(0.25, 1920), 0);
});
