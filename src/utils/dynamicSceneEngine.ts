import { COURSE_TOPICS } from '../data/courseData.ts';
import { getRobotScenario } from '../data/robotScenarios.ts';
import {
  getVideoScene,
  type BeginnerTipStep,
  type LineHighlightStep,
  type SceneTerminal,
  type SceneVisual,
  type VideoScene,
  type ZoomStep,
} from '../data/videoScenes.ts';
import { runRobotScenario } from './robotEngine.ts';
import type { CourseSlide, RobotStep, SubtitleCue } from '../types/course';

export interface DynamicRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  slide: CourseSlide;
  scene?: VideoScene;
  slideProgress: number; // 0..1 within slide
  slideDurationSec?: number; // real audio duration of this slide
  courseProgress: number; // 0..1 across export
  activeCue: SubtitleCue | null;
  theme: 'light' | 'dark';
  burnSubtitles: boolean;
  showProgressBar: boolean;
}

export interface TypingState {
  visibleLines: string[];
  activeCursorLine: number; // 0-indexed line where cursor currently sits
  isTyping: boolean;
  completed: boolean;
  charsRevealed: number;
}

export interface ZoomState {
  scale: number;
  focusX: number;
  focusY: number;
  callout?: string;
}

export interface TerminalState {
  visible: boolean;
  slideUpRatio: number; // 0..1
  typedCommand: string;
  commandDone: boolean;
  inputTyped: string;
  showInputCursor: boolean;
  revealedOutputCount: number;
}

export interface TipBannerState {
  visible: boolean;
  slideRatio: number; // 0..1
}

export const MAX_VISIBLE_CODE_LINES = 12;
export const TERMINAL_LINE_MS = 80;
export const ROBOT_STEP_MS = 350;
export const TRANSITION_DURATION_SEC = 0.25;

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Guaranteed >= 32px monospace code size at 1920x1080 (34px at 1080p, ~22.6px at 720p).
 */
export function computeCodeFontSizePx(width: number, compact = false): number {
  const baseAt1080p = compact ? 32 : 34;
  return Math.round(baseAt1080p * (width / 1920));
}

/**
 * Crisp 250ms slide-shift entrance offset in pixels.
 */
export function computeSlideTransitionX(
  elapsedInSlideSec: number,
  width: number
): number {
  if (elapsedInSlideSec >= TRANSITION_DURATION_SEC) return 0;
  const p = easeOutCubic(elapsedInSlideSec / TRANSITION_DURATION_SEC);
  return Math.round((1 - p) * width * 0.045);
}

/**
 * Deterministic fast programmer typing calculator (zero typos, finishes cleanly at endFrac).
 */
export function computeTypingState(
  codeLines: string[] | undefined,
  progress: number,
  startFrac = 0.04,
  endFrac = 0.42
): TypingState {
  if (!codeLines || codeLines.length === 0) {
    return {
      visibleLines: [],
      activeCursorLine: -1,
      isTyping: false,
      completed: true,
      charsRevealed: 0,
    };
  }

  const totalChars = codeLines.reduce((sum, l) => sum + l.length + 1, 0);
  if (progress <= startFrac) {
    return {
      visibleLines: [''],
      activeCursorLine: 0,
      isTyping: true,
      completed: false,
      charsRevealed: 0,
    };
  }
  if (progress >= endFrac) {
    return {
      visibleLines: codeLines,
      activeCursorLine: codeLines.length - 1,
      isTyping: false,
      completed: true,
      charsRevealed: totalChars,
    };
  }

  const span = Math.max(0.01, endFrac - startFrac);
  const ratio = clamp((progress - startFrac) / span);
  const charsTarget = Math.max(1, Math.floor(ratio * totalChars));

  let remaining = charsTarget;
  const visibleLines: string[] = [];
  let activeCursorLine = 0;

  for (let i = 0; i < codeLines.length; i++) {
    const line = codeLines[i];
    if (remaining <= 0) break;
    if (remaining >= line.length + 1) {
      visibleLines.push(line);
      remaining -= line.length + 1;
      activeCursorLine = Math.min(codeLines.length - 1, i + 1);
    } else {
      visibleLines.push(line.slice(0, remaining));
      activeCursorLine = i;
      remaining = 0;
      break;
    }
  }

  if (visibleLines.length === 0) {
    visibleLines.push('');
  }

  return {
    visibleLines,
    activeCursorLine,
    isTyping: true,
    completed: false,
    charsRevealed: charsTarget,
  };
}

/**
 * Computes which 1-indexed lines should receive the blue left bar highlight.
 * Returns null if no highlight window is active.
 */
export function computeActiveHighlight(
  highlights: LineHighlightStep[] | undefined,
  progress: number
): Set<number> | null {
  if (!highlights || highlights.length === 0) return null;
  for (const h of highlights) {
    if (progress >= h.startFrac && progress <= h.endFrac) {
      return new Set(h.lines);
    }
  }
  return null;
}

/**
 * Computes smooth 15-30% zoom-in and return transform for key code fragments.
 */
export function computeZoomTransform(
  zooms: ZoomStep[] | undefined,
  progress: number
): ZoomState {
  if (!zooms || zooms.length === 0) {
    return { scale: 1, focusX: 0.5, focusY: 0.5 };
  }
  for (const z of zooms) {
    if (progress >= z.startFrac && progress <= z.endFrac) {
      const span = Math.max(0.01, z.endFrac - z.startFrac);
      const local = (progress - z.startFrac) / span;
      let env = 1;
      if (local < 0.2) {
        env = easeInOutCubic(local / 0.2);
      } else if (local > 0.8) {
        env = easeInOutCubic((1 - local) / 0.2);
      }
      const scale = 1 + (z.scale - 1) * env;
      return {
        scale,
        focusX: z.focusX,
        focusY: z.focusY,
        callout: env > 0.45 ? z.callout : undefined,
      };
    }
  }
  return { scale: 1, focusX: 0.5, focusY: 0.5 };
}

/**
 * Computes animated dark terminal state: slide-up (300ms), command typing,
 * optional input() blinking cursor & response typing, and 80ms/line output reveal.
 */
export function computeTerminalState(
  terminal: SceneTerminal | undefined,
  progress: number,
  slideDurationSec: number
): TerminalState {
  if (!terminal || progress < terminal.showAtFrac) {
    return {
      visible: false,
      slideUpRatio: 0,
      typedCommand: '',
      commandDone: false,
      inputTyped: '',
      showInputCursor: false,
      revealedOutputCount: 0,
    };
  }

  const elapsedSec = (progress - terminal.showAtFrac) * Math.max(1, slideDurationSec);
  const slideUpRatio = easeOutCubic(elapsedSec / 0.3);

  const cmdStartSec = 0.22;
  const cmdDurSec = 0.42;
  const cmdElapsed = Math.max(0, elapsedSec - cmdStartSec);
  const cmdChars = Math.min(
    terminal.command.length,
    Math.floor((cmdElapsed / cmdDurSec) * terminal.command.length)
  );
  const commandDone = cmdElapsed >= cmdDurSec;
  const typedCommand = terminal.command.slice(0, cmdChars);

  let inputTyped = '';
  let showInputCursor = false;
  let outputStartSec = cmdStartSec + cmdDurSec + 0.14;

  if (terminal.inputPrompt) {
    const ip = terminal.inputPrompt;
    const ipStartSec = Math.max(
      outputStartSec,
      (ip.typeStartFrac - terminal.showAtFrac) * Math.max(1, slideDurationSec)
    );
    const ipEndSec = Math.max(
      ipStartSec + 0.35,
      (ip.typeEndFrac - terminal.showAtFrac) * Math.max(1, slideDurationSec)
    );
    if (elapsedSec >= cmdStartSec + cmdDurSec) {
      if (elapsedSec < ipStartSec) {
        showInputCursor = true;
      } else if (elapsedSec < ipEndSec) {
        const ipRatio = clamp((elapsedSec - ipStartSec) / (ipEndSec - ipStartSec));
        inputTyped = ip.typed.slice(0, Math.ceil(ipRatio * ip.typed.length));
        showInputCursor = true;
      } else {
        inputTyped = ip.typed;
        showInputCursor = false;
      }
    }
    outputStartSec = ipEndSec + 0.12;
  }

  const outputElapsedMs = Math.max(0, (elapsedSec - outputStartSec) * 1000);
  const revealedOutputCount =
    elapsedSec < outputStartSec
      ? 0
      : Math.min(
          terminal.lines.length,
          Math.floor(outputElapsedMs / TERMINAL_LINE_MS) + 1
        );

  return {
    visible: true,
    slideUpRatio,
    typedCommand,
    commandDone,
    inputTyped,
    showInputCursor,
    revealedOutputCount,
  };
}

/**
 * Computes green «Новичку» slide-up banner visibility for exactly `durationSec` (4s).
 */
export function computeTipBannerState(
  tip: BeginnerTipStep | undefined,
  progress: number,
  slideDurationSec: number
): TipBannerState {
  if (!tip) return { visible: false, slideRatio: 0 };
  const dur = Math.max(1, slideDurationSec);
  const elapsedSec = progress * dur;
  const startSec = tip.startFrac * dur;
  const endSec = Math.min(dur - 0.05, startSec + tip.durationSec);

  if (elapsedSec < startSec || elapsedSec > endSec) {
    return { visible: false, slideRatio: 0 };
  }
  const inRatio = easeOutCubic((elapsedSec - startSec) / 0.28);
  const outRatio = easeOutCubic((endSec - elapsedSec) / 0.28);
  return {
    visible: true,
    slideRatio: Math.min(inRatio, outRatio),
  };
}

/**
 * Computes Robot step state at 350ms/step using the existing runRobotScenario engine.
 */
export function computeRobotAnimationState(
  scenarioId: string | undefined,
  progress: number,
  slideDurationSec: number,
  startFrac = 0.3
): {
  scenario: NonNullable<ReturnType<typeof getRobotScenario>>;
  steps: RobotStep[];
  stepIndex: number;
  current: RobotStep;
  prev: RobotStep;
  interp: number;
} | null {
  const scenario = getRobotScenario(scenarioId);
  if (!scenario) return null;
  const steps = runRobotScenario(scenario);
  if (steps.length === 0) return null;

  const dur = Math.max(1, slideDurationSec);
  const availableMs = Math.max(400, (1 - startFrac) * dur * 1000);
  const totalSteps = Math.max(1, steps.length - 1);
  // 350ms per cell by default; gracefully compress only if slide audio is shorter than full run
  const stepMs = Math.min(ROBOT_STEP_MS, availableMs / (totalSteps + 0.5));
  const elapsedMs = Math.max(0, (progress - startFrac) * dur * 1000);
  const rawStep = elapsedMs / Math.max(80, stepMs);
  const stepIndex = Math.min(steps.length - 1, Math.floor(rawStep));
  const prevIndex = Math.max(0, stepIndex - 1);
  const interp = stepIndex === 0 ? 1 : easeOutCubic(rawStep - stepIndex);

  return {
    scenario,
    steps,
    stepIndex,
    current: steps[stepIndex],
    prev: steps[prevIndex],
    interp,
  };
}

/**
 * Smoothly scrolls code when more than 12 lines exist so max 12 lines appear at once.
 */
export function computeCodeScrollOffset(
  totalLines: number,
  focusLine0: number,
  maxVisible = MAX_VISIBLE_CODE_LINES
): number {
  if (totalLines <= maxVisible) return 0;
  const maxStart = totalLines - maxVisible;
  const desired = Math.max(0, focusLine0 - Math.floor(maxVisible * 0.65));
  return Math.min(maxStart, desired);
}

// --- Palette & Syntax Tokenizer ---

interface DynamicPalette {
  bg: string;
  grid: string;
  surface: string;
  surfaceBorder: string;
  editorBg: string;
  editorHeader: string;
  termBg: string;
  termHeader: string;
  ink: string;
  muted: string;
  blue: string;
  blueGlow: string;
  red: string;
  redSoft: string;
  green: string;
  greenSoft: string;
  amber: string;
  purple: string;
  cyan: string;
  comment: string;
  subBg: string;
  subText: string;
}

const DARK_THEME: DynamicPalette = {
  bg: '#0f1626',
  grid: 'rgba(122, 165, 255, 0.065)',
  surface: '#162036',
  surfaceBorder: '#29395b',
  editorBg: '#0b1120',
  editorHeader: '#131c31',
  termBg: '#080c15',
  termHeader: '#121929',
  ink: '#edf2fb',
  muted: '#94a5c6',
  blue: '#5b96ff',
  blueGlow: 'rgba(91, 150, 255, 0.14)',
  red: '#ff6b7f',
  redSoft: 'rgba(255, 107, 127, 0.14)',
  green: '#4ade9c',
  greenSoft: 'rgba(20, 83, 56, 0.92)',
  amber: '#fbbf24',
  purple: '#c084fc',
  cyan: '#38bdf8',
  comment: '#7487ab',
  subBg: 'rgba(7, 11, 20, 0.9)',
  subText: '#f8fafc',
};

const LIGHT_THEME: DynamicPalette = {
  bg: '#fbfcff',
  grid: 'rgba(36, 87, 197, 0.08)',
  surface: '#f2f6fc',
  surfaceBorder: '#d2dcef',
  editorBg: '#0f172a',
  editorHeader: '#1a243d',
  termBg: '#090d16',
  termHeader: '#141c2e',
  ink: '#13203a',
  muted: '#52627e',
  blue: '#2457c5',
  blueGlow: 'rgba(36, 87, 197, 0.18)',
  red: '#c92239',
  redSoft: 'rgba(201, 34, 57, 0.12)',
  green: '#15804a',
  greenSoft: 'rgba(21, 128, 74, 0.94)',
  amber: '#d97706',
  purple: '#7c3aed',
  cyan: '#0284c7',
  comment: '#7f91b3',
  subBg: 'rgba(15, 22, 38, 0.9)',
  subText: '#f8fafc',
};

const PY_KEYWORDS = new Set([
  'def',
  'if',
  'elif',
  'else',
  'for',
  'in',
  'while',
  'return',
  'import',
  'from',
  'as',
  'and',
  'or',
  'not',
  'break',
  'continue',
  'global',
  'True',
  'False',
  'None',
]);

const PY_BUILTINS = new Set([
  'print',
  'input',
  'int',
  'float',
  'str',
  'bool',
  'len',
  'range',
  'list',
  'tuple',
  'type',
  'round',
  'abs',
  'max',
  'min',
  'sum',
]);

interface CodeToken {
  text: string;
  color: string;
}

function tokenizePythonLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Comment
    if (ch === '#') {
      tokens.push({ text: line.slice(i), color: '#788cb0' });
      break;
    }

    // f-string or regular string
    if (
      ch === '"' ||
      ch === "'" ||
      (ch === 'f' && (line[i + 1] === '"' || line[i + 1] === "'"))
    ) {
      const start = i;
      if (ch === 'f') i++;
      const quote = line[i++];
      while (i < line.length && line[i] !== quote) {
        if (line[i] === '\\' && i + 1 < line.length) i += 2;
        else i++;
      }
      if (i < line.length) i++;
      tokens.push({ text: line.slice(start, i), color: '#6ee7b7' });
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < line.length && /[0-9.]/.test(line[i])) i++;
      tokens.push({ text: line.slice(start, i), color: '#fbbf24' });
      continue;
    }

    // Identifiers / keywords / builtins
    if (/[A-Za-z_@]/.test(ch)) {
      const start = i;
      while (i < line.length && /[A-Za-z0-9_@]/.test(line[i])) i++;
      const word = line.slice(start, i);
      if (word.startsWith('@')) {
        tokens.push({ text: word, color: '#fbbf24' });
      } else if (PY_KEYWORDS.has(word)) {
        tokens.push({ text: word, color: '#c084fc' });
      } else if (PY_BUILTINS.has(word)) {
        tokens.push({ text: word, color: '#38bdf8' });
      } else {
        tokens.push({ text: word, color: '#e8eefb' });
      }
      continue;
    }

    // Punctuation / operators
    tokens.push({ text: ch, color: '#cbd5f5' });
    i++;
  }

  return tokens;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, Math.max(0, w / 2), Math.max(0, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWindowDots(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number
): void {
  const r = Math.max(3, 5 * s);
  const gap = Math.round(16 * s);
  const colors = ['#ff5f56', '#ffbd2e', '#27c93f'];
  colors.forEach((c, idx) => {
    ctx.beginPath();
    ctx.arc(x + idx * gap, y, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawCodeEditor(params: {
  ctx: CanvasRenderingContext2D;
  p: DynamicPalette;
  x: number;
  y: number;
  w: number;
  h: number;
  s: number;
  width: number;
  fileName?: string;
  allLines: string[];
  typing: TypingState;
  highlightLines: Set<number> | null;
  elapsedSec: number;
  compactFont?: boolean;
}): void {
  const {
    ctx,
    p,
    x,
    y,
    w,
    h,
    s,
    width,
    fileName,
    allLines,
    typing,
    highlightLines,
    elapsedSec,
    compactFont,
  } = params;

  const headerH = Math.round(34 * s);
  drawRoundedRect(ctx, x, y, w, h, Math.round(12 * s));
  ctx.fillStyle = p.editorBg;
  ctx.fill();
  ctx.strokeStyle = p.surfaceBorder;
  ctx.lineWidth = Math.max(1.2, 1.5 * s);
  ctx.stroke();

  // Header strip
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, Math.round(12 * s));
  ctx.clip();
  ctx.fillStyle = p.editorHeader;
  ctx.fillRect(x, y, w, headerH);
  drawWindowDots(ctx, x + Math.round(18 * s), y + headerH / 2, s);

  if (fileName) {
    ctx.fillStyle = '#9db0d1';
    ctx.font = `500 ${Math.round(13.5 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(fileName, x + Math.round(74 * s), y + Math.round(22 * s));
  }

  // Compute font size (>= 32px at 1080p) and smooth scroll offset for > 12 lines
  const fontSize = computeCodeFontSizePx(width, compactFont);
  const lineH = Math.round(fontSize * 1.46);
  const focusLine0 =
    highlightLines && highlightLines.size > 0
      ? Math.max(...Array.from(highlightLines)) - 1
      : Math.max(0, typing.activeCursorLine);
  const scrollStart = computeCodeScrollOffset(
    allLines.length,
    focusLine0,
    MAX_VISIBLE_CODE_LINES
  );
  const visibleSlice = typing.visibleLines.slice(
    scrollStart,
    scrollStart + MAX_VISIBLE_CODE_LINES
  );

  const gutterW = Math.round(44 * s);
  const padTop = headerH + Math.round(18 * s);
  const codeStartX = x + gutterW + Math.round(14 * s);

  ctx.font = `400 ${fontSize}px "JetBrains Mono", monospace`;

  visibleSlice.forEach((lineText, idx) => {
    const absLineIdx0 = scrollStart + idx;
    const lineNum1 = absLineIdx0 + 1;
    const rowTop = y + padTop + idx * lineH;
    const baselineY = rowTop + Math.round(fontSize * 0.85);
    if (rowTop + lineH > y + h + 4) return;

    const hasHighlight = highlightLines !== null && highlightLines.size > 0;
    const isHighlighted = hasHighlight && highlightLines.has(lineNum1);
    const lineAlpha = hasHighlight ? (isHighlighted ? 1 : 0.5) : 1;

    if (isHighlighted) {
      ctx.fillStyle = p.blueGlow;
      ctx.fillRect(x + 2, rowTop - Math.round(3 * s), w - 4, lineH);
      // Signature blue left highlight bar
      ctx.fillStyle = p.blue;
      ctx.fillRect(x + 2, rowTop - Math.round(3 * s), Math.round(5 * s), lineH);
    }

    ctx.save();
    ctx.globalAlpha = lineAlpha;

    // Line number
    ctx.fillStyle = isHighlighted ? p.blue : '#536587';
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.round(fontSize * 0.72)}px "JetBrains Mono", monospace`;
    ctx.fillText(String(lineNum1), x + gutterW - Math.round(6 * s), baselineY);
    ctx.textAlign = 'left';

    // Syntax-highlighted tokens
    ctx.font = `400 ${fontSize}px "JetBrains Mono", monospace`;
    let tx = codeStartX;
    const tokens = tokenizePythonLine(lineText);
    for (const tok of tokens) {
      ctx.fillStyle = tok.color;
      ctx.fillText(tok.text, tx, baselineY);
      tx += ctx.measureText(tok.text).width;
    }

    // Typing cursor (blinking block/bar)
    const blinkOn = Math.floor(elapsedSec * 3.2) % 2 === 0;
    if (typing.isTyping && absLineIdx0 === typing.activeCursorLine) {
      ctx.fillStyle = p.blue;
      ctx.fillRect(
        tx + Math.round(2 * s),
        rowTop + Math.round(2 * s),
        Math.max(2.5, 3 * s),
        Math.round(fontSize * 1.05)
      );
    } else if (!typing.isTyping && absLineIdx0 === allLines.length - 1 && blinkOn && !hasHighlight) {
      ctx.fillStyle = 'rgba(91, 150, 255, 0.55)';
      ctx.fillRect(
        tx + Math.round(2 * s),
        rowTop + Math.round(2 * s),
        Math.max(2, 2.5 * s),
        Math.round(fontSize * 1.0)
      );
    }

    ctx.restore();
  });

  ctx.restore();
}

function drawTerminalWindow(params: {
  ctx: CanvasRenderingContext2D;
  p: DynamicPalette;
  x: number;
  y: number;
  w: number;
  h: number;
  s: number;
  terminal: SceneTerminal;
  termState: TerminalState;
  elapsedSec: number;
}): void {
  const { ctx, p, x, y, w, h, s, terminal, termState, elapsedSec } = params;
  if (!termState.visible) return;

  const slideOffset = Math.round((1 - termState.slideUpRatio) * (h + 40 * s));
  const ty = y + slideOffset;
  const headerH = Math.round(30 * s);

  ctx.save();
  ctx.globalAlpha = clamp(termState.slideUpRatio * 1.25);

  drawRoundedRect(ctx, x, ty, w, h, Math.round(12 * s));
  ctx.fillStyle = p.termBg;
  ctx.fill();
  ctx.strokeStyle = '#2d3d61';
  ctx.lineWidth = Math.max(1.2, 1.5 * s);
  ctx.stroke();

  drawRoundedRect(ctx, x, ty, w, h, Math.round(12 * s));
  ctx.clip();

  ctx.fillStyle = p.termHeader;
  ctx.fillRect(x, ty, w, headerH);
  drawWindowDots(ctx, x + Math.round(16 * s), ty + headerH / 2, s * 0.9);

  ctx.fillStyle = '#8b9ec2';
  ctx.font = `500 ${Math.round(12.5 * s)}px "JetBrains Mono", monospace`;
  ctx.fillText(
    terminal.mode === 'repl' ? 'python 3.12' : 'terminal',
    x + Math.round(68 * s),
    ty + Math.round(19.5 * s)
  );

  const fontPx = Math.round(17.5 * s);
  const lineH = Math.round(25 * s);
  ctx.font = `400 ${fontPx}px "JetBrains Mono", monospace`;

  let cy = ty + headerH + Math.round(24 * s);
  const padX = x + Math.round(18 * s);
  const blinkOn = Math.floor(elapsedSec * 3.5) % 2 === 0;

  // Command line
  const promptPrefix = terminal.mode === 'repl' ? '>>> ' : '$ ';
  ctx.fillStyle = terminal.mode === 'repl' ? '#5b96ff' : '#4ade9c';
  ctx.fillText(promptPrefix, padX, cy);
  const promptW = ctx.measureText(promptPrefix).width;

  ctx.fillStyle = '#e8eefb';
  ctx.fillText(termState.typedCommand, padX + promptW, cy);
  if (!termState.commandDone && blinkOn) {
    const cw = ctx.measureText(termState.typedCommand).width;
    ctx.fillStyle = '#4ade9c';
    ctx.fillRect(padX + promptW + cw + 2, cy - fontPx + 3, Math.round(8 * s), fontPx);
  }
  cy += lineH + Math.round(3 * s);

  // Optional input() prompt with blinking cursor and typed user answer
  if (terminal.inputPrompt && termState.commandDone) {
    ctx.fillStyle = '#d7e2f7';
    ctx.fillText(terminal.inputPrompt.prompt, padX, cy);
    const pw = ctx.measureText(terminal.inputPrompt.prompt).width;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(termState.inputTyped, padX + pw, cy);
    if (termState.showInputCursor && blinkOn) {
      const iw = ctx.measureText(termState.inputTyped).width;
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(
        padX + pw + iw + Math.round(3 * s),
        cy - fontPx + Math.round(3 * s),
        Math.round(9 * s),
        fontPx
      );
    }
    cy += lineH;
  }

  // Output lines (80ms per line)
  const visibleLines = terminal.lines.slice(0, termState.revealedOutputCount);
  for (const outLine of visibleLines) {
    if (cy > ty + h - Math.round(10 * s)) break;
    if (outLine.kind === 'error') {
      ctx.fillStyle = '#ff6b7f';
      ctx.font = `600 ${fontPx}px "JetBrains Mono", monospace`;
    } else if (outLine.kind === 'muted') {
      ctx.fillStyle = '#8b9ec2';
      ctx.font = `400 ${Math.round(fontPx * 0.92)}px "JetBrains Mono", monospace`;
    } else if (outLine.kind === 'success') {
      ctx.fillStyle = '#4ade9c';
      ctx.font = `500 ${fontPx}px "JetBrains Mono", monospace`;
    } else {
      ctx.fillStyle = '#f1f5fe';
      ctx.font = `400 ${fontPx}px "JetBrains Mono", monospace`;
    }
    ctx.fillText(outLine.text, padX, cy, w - Math.round(36 * s));
    cy += lineH;
  }

  ctx.restore();
}

function drawRobotGridPanel(params: {
  ctx: CanvasRenderingContext2D;
  p: DynamicPalette;
  x: number;
  y: number;
  w: number;
  h: number;
  s: number;
  robotState: NonNullable<ReturnType<typeof computeRobotAnimationState>>;
}): void {
  const { ctx, p, x, y, w, h, s, robotState } = params;
  const { scenario, steps, stepIndex, current, prev, interp } = robotState;

  drawRoundedRect(ctx, x, y, w, h, Math.round(14 * s));
  ctx.fillStyle = p.surface;
  ctx.fill();
  ctx.strokeStyle = p.surfaceBorder;
  ctx.lineWidth = Math.max(1.4, 1.8 * s);
  ctx.stroke();

  // Header
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(14 * s)}px "Golos Text", system-ui, sans-serif`;
  ctx.fillText(
    `Поле Робота · шаг ${stepIndex} / ${steps.length - 1}`,
    x + Math.round(18 * s),
    y + Math.round(28 * s)
  );

  ctx.fillStyle = p.blue;
  ctx.textAlign = 'right';
  ctx.font = `500 ${Math.round(13.5 * s)}px "JetBrains Mono", monospace`;
  ctx.fillText(current.action, x + w - Math.round(18 * s), y + Math.round(28 * s));
  ctx.textAlign = 'left';

  const pad = Math.round(20 * s);
  const gridAreaW = w - pad * 2;
  const gridAreaH = h - Math.round(62 * s);
  const cellS = Math.min(
    Math.floor(gridAreaW / scenario.cols),
    Math.floor(gridAreaH / scenario.rows)
  );
  const gx = x + Math.round((w - cellS * scenario.cols) / 2);
  const gy = y + Math.round(44 * s) + Math.round((gridAreaH - cellS * scenario.rows) / 2);

  const filledSet = new Set(current.filled);
  for (let cx = 0; cx < scenario.cols; cx++) {
    for (let cy = 0; cy < scenario.rows; cy++) {
      const isFilled = filledSet.has(`${cx},${cy}`);
      drawRoundedRect(
        ctx,
        gx + cx * cellS + 2,
        gy + cy * cellS + 2,
        cellS - 4,
        cellS - 4,
        Math.round(5 * s)
      );
      ctx.fillStyle = isFilled ? p.blue : p.bg;
      ctx.fill();
      ctx.strokeStyle = isFilled ? p.blue : p.surfaceBorder;
      ctx.lineWidth = Math.max(1, 1 * s);
      ctx.stroke();
    }
  }

  // Outer field frame
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(2, 2.5 * s);
  ctx.strokeRect(gx, gy, cellS * scenario.cols, cellS * scenario.rows);

  // Red internal walls
  ctx.strokeStyle = p.red;
  ctx.lineWidth = Math.max(4.5, 6 * s);
  ctx.lineCap = 'round';
  for (const wall of scenario.walls) {
    ctx.beginPath();
    if (wall.side === 'right') {
      const wx = gx + (wall.x + 1) * cellS;
      ctx.moveTo(wx, gy + wall.y * cellS);
      ctx.lineTo(wx, gy + (wall.y + 1) * cellS);
    } else {
      const wy = gy + (wall.y + 1) * cellS;
      ctx.moveTo(gx + wall.x * cellS, wy);
      ctx.lineTo(gx + (wall.x + 1) * cellS, wy);
    }
    ctx.stroke();
  }

  // Smoothly interpolated Robot avatar
  const drawX = prev.x + (current.x - prev.x) * interp;
  const drawY = prev.y + (current.y - prev.y) * interp;
  const rx = gx + drawX * cellS;
  const ry = gy + drawY * cellS;
  const padR = Math.round(cellS * 0.14);

  drawRoundedRect(
    ctx,
    rx + padR,
    ry + padR,
    cellS - padR * 2,
    cellS - padR * 2,
    Math.round(7 * s)
  );
  ctx.fillStyle = p.ink;
  ctx.fill();

  const visorW = cellS - padR * 2.6;
  const visorH = Math.round((cellS - padR * 2) * 0.42);
  drawRoundedRect(
    ctx,
    rx + (cellS - visorW) / 2,
    ry + padR + Math.round(cellS * 0.1),
    visorW,
    visorH,
    Math.round(4 * s)
  );
  ctx.fillStyle = p.bg;
  ctx.fill();

  ctx.fillStyle = p.blue;
  const eyeY = ry + padR + Math.round(cellS * 0.1) + visorH / 2;
  const eyeR = Math.max(2.2, cellS * 0.068);
  ctx.beginPath();
  ctx.arc(rx + cellS * 0.38, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(rx + cellS * 0.62, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
}

function drawVisualDiagram(params: {
  ctx: CanvasRenderingContext2D;
  p: DynamicPalette;
  visual: SceneVisual;
  x: number;
  y: number;
  w: number;
  h: number;
  s: number;
  progress: number;
}): void {
  const { ctx, p, visual, x, y, w, h, s, progress } = params;

  if (visual.kind === 'rangeTape') {
    const count = visual.maxVal - visual.minVal + 1;
    const gap = Math.round(12 * s);
    const cellW = Math.min(Math.round(92 * s), Math.floor((w - gap * (count - 1)) / count));
    const cellH = Math.round(78 * s);
    const totalW = count * cellW + (count - 1) * gap;
    const startX = x + Math.round((w - totalW) / 2);
    const cellY = y + Math.round(18 * s);

    const activeCount = visual.stop - visual.start;
    const revealRatio = clamp(
      (progress - visual.revealStartFrac) /
        Math.max(0.05, visual.revealEndFrac - visual.revealStartFrac)
    );
    const litSoFar = Math.ceil(revealRatio * (activeCount + 1));

    for (let i = 0; i < count; i++) {
      const val = visual.minVal + i;
      const cx = startX + i * (cellW + gap);
      const isInRange = val >= visual.start && val < visual.stop;
      const isLit = isInRange && val - visual.start < litSoFar;
      const isStop = val === visual.stop && litSoFar > activeCount;

      drawRoundedRect(ctx, cx, cellY, cellW, cellH, Math.round(12 * s));
      if (isLit) {
        ctx.fillStyle = p.blue;
        ctx.fill();
      } else if (isStop) {
        ctx.fillStyle = p.redSoft;
        ctx.fill();
        ctx.strokeStyle = p.red;
        ctx.lineWidth = Math.max(2.5, 3 * s);
        ctx.setLineDash([7 * s, 5 * s]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = p.surface;
        ctx.fill();
        ctx.strokeStyle = p.surfaceBorder;
        ctx.lineWidth = Math.max(1.2, 1.5 * s);
        ctx.stroke();
      }

      ctx.fillStyle = isLit ? '#ffffff' : isStop ? p.red : p.muted;
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(30 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(String(val), cx + cellW / 2, cellY + Math.round(50 * s));

      if (val === visual.start) {
        ctx.fillStyle = p.blue;
        ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
        ctx.fillText('start', cx + cellW / 2, cellY + cellH + Math.round(24 * s));
      } else if (val === visual.stop) {
        ctx.fillStyle = p.red;
        ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
        ctx.fillText('stop (не входит)', cx + cellW / 2, cellY + cellH + Math.round(24 * s));
      }
      ctx.textAlign = 'left';
    }

    if (revealRatio > 0.72) {
      const fAlpha = easeOutCubic((revealRatio - 0.72) / 0.25);
      ctx.save();
      ctx.globalAlpha = fAlpha;
      const badgeW = Math.round(420 * s);
      const badgeH = Math.round(42 * s);
      const bx = x + Math.round((w - badgeW) / 2);
      const by = cellY + cellH + Math.round(44 * s);
      drawRoundedRect(ctx, bx, by, badgeW, badgeH, Math.round(10 * s));
      ctx.fillStyle = p.blueGlow;
      ctx.fill();
      ctx.strokeStyle = p.blue;
      ctx.lineWidth = Math.max(1.2, 1.5 * s);
      ctx.stroke();
      ctx.fillStyle = p.ink;
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.round(18 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(visual.formula, x + w / 2, by + Math.round(27 * s));
      ctx.textAlign = 'left';
      ctx.restore();
    }
    return;
  }

  if (visual.kind === 'listCells') {
    const gap = Math.round(16 * s);
    const cellW = Math.round(118 * s);
    const cellH = Math.round(72 * s);
    const totalW = visual.items.length * cellW + (visual.items.length - 1) * gap;
    const startX = x + Math.round((w - totalW) / 2);
    const cellY = y + Math.round(34 * s);

    let activeIdx = -1;
    let activeLabel = '';
    for (const hStep of visual.highlightIdxAt) {
      if (progress >= hStep.frac) {
        activeIdx = hStep.idx;
        activeLabel = hStep.label;
      }
    }

    visual.items.forEach((item, idx) => {
      const cx = startX + idx * (cellW + gap);
      const isAct = idx === activeIdx;

      ctx.textAlign = 'center';
      ctx.fillStyle = isAct ? p.blue : p.muted;
      ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(item.posIdx, cx + cellW / 2, cellY - Math.round(10 * s));

      drawRoundedRect(ctx, cx, cellY, cellW, cellH, Math.round(12 * s));
      ctx.fillStyle = isAct ? p.blue : p.surface;
      ctx.fill();
      ctx.strokeStyle = isAct ? p.blue : p.surfaceBorder;
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.stroke();

      const shownValue = activeLabel.includes('= 25') && idx === 1 ? '25' : item.value;
      ctx.fillStyle = isAct ? '#ffffff' : p.ink;
      ctx.font = `700 ${Math.round(26 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(shownValue, cx + cellW / 2, cellY + Math.round(46 * s));

      ctx.fillStyle = p.red;
      ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(item.negIdx, cx + cellW / 2, cellY + cellH + Math.round(22 * s));
      ctx.textAlign = 'left';
    });

    if (activeLabel) {
      ctx.fillStyle = p.blue;
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.round(17 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(activeLabel, x + w / 2, cellY + cellH + Math.round(54 * s));
      ctx.textAlign = 'left';
    }
    return;
  }

  if (visual.kind === 'sliceCells') {
    let activeSlice = visual.slices[0];
    for (const sl of visual.slices) {
      if (progress >= sl.frac) activeSlice = sl;
    }
    const activeSet = new Set(activeSlice.indices);
    const gap = Math.round(12 * s);
    const cellW = Math.round(96 * s);
    const cellH = Math.round(68 * s);
    const totalW = visual.items.length * cellW + (visual.items.length - 1) * gap;
    const startX = x + Math.round((w - totalW) / 2);
    const cellY = y + Math.round(26 * s);

    visual.items.forEach((val, idx) => {
      const cx = startX + idx * (cellW + gap);
      const isHit = activeSet.has(idx);
      ctx.textAlign = 'center';
      ctx.fillStyle = p.muted;
      ctx.font = `500 ${Math.round(14 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(String(idx), cx + cellW / 2, cellY - Math.round(8 * s));

      drawRoundedRect(ctx, cx, cellY, cellW, cellH, Math.round(10 * s));
      ctx.fillStyle = isHit ? (activeSlice.reverse ? p.purple : p.blue) : p.surface;
      ctx.fill();
      ctx.strokeStyle = isHit ? '#ffffff' : p.surfaceBorder;
      ctx.lineWidth = Math.max(1.2, 1.5 * s);
      ctx.stroke();

      ctx.fillStyle = isHit ? '#ffffff' : p.muted;
      ctx.font = `700 ${Math.round(24 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(val, cx + cellW / 2, cellY + Math.round(43 * s));
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = p.ink;
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(20 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(
      activeSlice.label,
      x + w / 2,
      cellY + cellH + Math.round(36 * s)
    );
    ctx.textAlign = 'left';
    return;
  }

  if (visual.kind === 'varBoxes') {
    const gap = Math.round(18 * s);
    const boxW = Math.floor((w - gap * (visual.boxes.length - 1)) / visual.boxes.length);
    const boxH = Math.round(118 * s);
    visual.boxes.forEach((box, idx) => {
      if (progress < box.showAtFrac) return;
      const alpha = easeOutCubic((progress - box.showAtFrac) / 0.12);
      const isUpdated =
        Boolean(box.updatedValue) &&
        typeof box.updateAtFrac === 'number' &&
        progress >= box.updateAtFrac;
      const bx = x + idx * (boxW + gap);

      ctx.save();
      ctx.globalAlpha = alpha;
      drawRoundedRect(ctx, bx, y + Math.round(12 * s), boxW, boxH, Math.round(12 * s));
      ctx.fillStyle = p.surface;
      ctx.fill();
      ctx.strokeStyle = isUpdated ? p.amber : p.blue;
      ctx.lineWidth = Math.max(1.8, 2.2 * s);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(box.name, bx + Math.round(16 * s), y + Math.round(40 * s));

      ctx.fillStyle = isUpdated ? p.amber : p.blue;
      ctx.textAlign = 'right';
      ctx.fillText(
        isUpdated ? box.updatedType || '' : box.typeTag,
        bx + boxW - Math.round(16 * s),
        y + Math.round(40 * s)
      );
      ctx.textAlign = 'left';

      ctx.fillStyle = p.ink;
      ctx.font = `700 ${Math.round(23 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        isUpdated ? box.updatedValue || '' : box.value,
        bx + Math.round(16 * s),
        y + Math.round(92 * s),
        boxW - Math.round(32 * s)
      );
      ctx.restore();
    });
    return;
  }

  if (visual.kind === 'numberLine') {
    if (progress < visual.showAtFrac) return;
    const alpha = easeOutCubic((progress - visual.showAtFrac) / 0.15);
    ctx.save();
    ctx.globalAlpha = alpha;
    const lineY = y + Math.round(64 * s);
    const padX = Math.round(24 * s);
    const lx = x + padX;
    const lw = w - padX * 2;
    const mapX = (val: number) =>
      lx + ((val - visual.min) / (visual.max - visual.min)) * lw;

    ctx.strokeStyle = p.surfaceBorder;
    ctx.lineWidth = Math.max(3, 4 * s);
    ctx.beginPath();
    ctx.moveTo(lx, lineY);
    ctx.lineTo(lx + lw, lineY);
    ctx.stroke();

    // Active (0, 10) interval
    const lowX = mapX(visual.low);
    const highX = mapX(visual.high);
    ctx.strokeStyle = p.blue;
    ctx.lineWidth = Math.max(6, 8 * s);
    ctx.beginPath();
    ctx.moveTo(lowX, lineY);
    ctx.lineTo(highX, lineY);
    ctx.stroke();

    // Ticks
    [visual.low, visual.xVal, visual.high].forEach((val) => {
      const tx = mapX(val);
      ctx.beginPath();
      ctx.arc(tx, lineY, Math.round(val === visual.xVal ? 10 * s : 7 * s), 0, Math.PI * 2);
      ctx.fillStyle = val === visual.xVal ? p.green : p.bg;
      ctx.fill();
      ctx.strokeStyle = val === visual.xVal ? '#ffffff' : p.blue;
      ctx.lineWidth = Math.max(2, 2.5 * s);
      ctx.stroke();

      ctx.fillStyle = val === visual.xVal ? p.green : p.ink;
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(17 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        val === visual.xVal ? `x = ${val}` : String(val),
        tx,
        lineY - Math.round(18 * s)
      );
    });
    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  if (visual.kind === 'candies') {
    if (progress < visual.showAtFrac) return;
    const alpha = easeOutCubic((progress - visual.showAtFrac) / 0.14);
    ctx.save();
    ctx.globalAlpha = alpha;
    const each = Math.floor(visual.total / visual.people);
    const rem = visual.total % visual.people;
    const boxW = Math.round(92 * s);
    const boxH = Math.round(74 * s);
    const gap = Math.round(12 * s);

    for (let i = 0; i < visual.people; i++) {
      const bx = x + i * (boxW + gap);
      drawRoundedRect(ctx, bx, y + Math.round(10 * s), boxW, boxH, Math.round(10 * s));
      ctx.fillStyle = p.blueGlow;
      ctx.fill();
      ctx.strokeStyle = p.blue;
      ctx.lineWidth = Math.max(1.5, 1.8 * s);
      ctx.stroke();

      ctx.fillStyle = p.ink;
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(22 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(`${each}`, bx + boxW / 2, y + Math.round(54 * s));
    }

    const remX = x + visual.people * (boxW + gap) + Math.round(16 * s);
    drawRoundedRect(ctx, remX, y + Math.round(10 * s), Math.round(145 * s), boxH, Math.round(10 * s));
    ctx.fillStyle = p.redSoft;
    ctx.fill();
    ctx.strokeStyle = p.red;
    ctx.stroke();
    ctx.fillStyle = p.red;
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(20 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(`остаток ${rem}`, remX + Math.round(72 * s), y + Math.round(54 * s));
    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  if (visual.kind === 'truthyCards') {
    const colW = Math.floor((w - Math.round(20 * s)) / 2);
    // Falsy panel
    drawRoundedRect(ctx, x, y, colW, h, Math.round(12 * s));
    ctx.fillStyle = p.redSoft;
    ctx.fill();
    ctx.strokeStyle = p.red;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.stroke();

    ctx.fillStyle = p.red;
    ctx.font = `700 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
    ctx.fillText('Ложь (False)', x + Math.round(16 * s), y + Math.round(28 * s));

    const revealedFalsy = Math.min(
      visual.falsy.length,
      Math.max(1, Math.floor(((progress - visual.revealStartFrac) / 0.35) * visual.falsy.length))
    );
    let fx = x + Math.round(16 * s);
    let fy = y + Math.round(56 * s);
    ctx.font = `600 ${Math.round(17 * s)}px "JetBrains Mono", monospace`;
    for (let i = 0; i < revealedFalsy; i++) {
      const tag = visual.falsy[i];
      const tw = ctx.measureText(tag).width + Math.round(22 * s);
      if (fx + tw > x + colW - Math.round(12 * s)) {
        fx = x + Math.round(16 * s);
        fy += Math.round(36 * s);
      }
      drawRoundedRect(ctx, fx, fy - Math.round(20 * s), tw, Math.round(28 * s), Math.round(6 * s));
      ctx.fillStyle = p.surface;
      ctx.fill();
      ctx.fillStyle = p.ink;
      ctx.fillText(tag, fx + Math.round(11 * s), fy);
      fx += tw + Math.round(8 * s);
    }

    // Truthy panel
    const rx = x + colW + Math.round(20 * s);
    drawRoundedRect(ctx, rx, y, colW, h, Math.round(12 * s));
    ctx.fillStyle = 'rgba(74, 222, 156, 0.12)';
    ctx.fill();
    ctx.strokeStyle = p.green;
    ctx.stroke();

    ctx.fillStyle = p.green;
    ctx.font = `700 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
    ctx.fillText('Истина (True)', rx + Math.round(16 * s), y + Math.round(28 * s));

    let tx = rx + Math.round(16 * s);
    const ty = y + Math.round(56 * s);
    ctx.font = `600 ${Math.round(17 * s)}px "JetBrains Mono", monospace`;
    visual.truthy.forEach((tag) => {
      const tw = ctx.measureText(tag).width + Math.round(22 * s);
      drawRoundedRect(ctx, tx, ty - Math.round(20 * s), tw, Math.round(28 * s), Math.round(6 * s));
      ctx.fillStyle = p.surface;
      ctx.fill();
      ctx.fillStyle = p.ink;
      ctx.fillText(tag, tx + Math.round(11 * s), ty);
      tx += tw + Math.round(8 * s);
    });
    return;
  }

  if (visual.kind === 'aliasArrows') {
    if (progress < visual.showAtFrac) return;
    const appended = progress >= visual.appendAtFrac;
    drawRoundedRect(ctx, x, y, w, h, Math.round(12 * s));
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.strokeStyle = p.surfaceBorder;
    ctx.stroke();

    ctx.font = `700 ${Math.round(20 * s)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = p.blue;
    ctx.fillText('a ──┐', x + Math.round(24 * s), y + Math.round(42 * s));
    ctx.fillStyle = p.amber;
    ctx.fillText('b ──┘', x + Math.round(24 * s), y + Math.round(80 * s));

    drawRoundedRect(ctx, x + Math.round(110 * s), y + Math.round(28 * s), w - Math.round(134 * s), Math.round(58 * s), Math.round(10 * s));
    ctx.fillStyle = p.blueGlow;
    ctx.fill();
    ctx.strokeStyle = p.blue;
    ctx.stroke();

    ctx.fillStyle = p.ink;
    ctx.textAlign = 'center';
    ctx.fillText(
      appended ? '[1, 2, 3]' : '[1, 2]',
      x + Math.round(110 * s) + (w - Math.round(134 * s)) / 2,
      y + Math.round(64 * s)
    );
    ctx.textAlign = 'left';
    return;
  }

  if (visual.kind === 'tupleLock') {
    const isErr = progress >= visual.errorAtFrac;
    drawRoundedRect(ctx, x, y, w, h, Math.round(12 * s));
    ctx.fillStyle = isErr ? p.redSoft : p.surface;
    ctx.fill();
    ctx.strokeStyle = isErr ? p.red : p.blue;
    ctx.lineWidth = Math.max(1.8, 2.2 * s);
    ctx.stroke();

    ctx.fillStyle = isErr ? p.red : p.ink;
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(26 * s)}px "JetBrains Mono", monospace`;
    ctx.fillText(
      `point = (${visual.values.join(', ')})  🔒`,
      x + w / 2,
      y + Math.round(h * 0.52)
    );
    ctx.font = `500 ${Math.round(15 * s)}px "Golos Text", sans-serif`;
    ctx.fillStyle = isErr ? p.red : p.muted;
    ctx.fillText(
      isErr ? 'Изменить элемент нельзя → TypeError' : 'Только чтение (immutable)',
      x + w / 2,
      y + Math.round(h * 0.82)
    );
    ctx.textAlign = 'left';
    return;
  }

  if (visual.kind === 'badFilename') {
    const items = [
      { name: visual.goodFile, ok: true },
      ...visual.badFiles.map((f) => ({ name: f, ok: false })),
    ];
    const gap = Math.round(16 * s);
    const cardW = Math.floor((w - gap * (items.length - 1)) / items.length);
    items.forEach((item, idx) => {
      const cx = x + idx * (cardW + gap);
      const showWarn = !item.ok && progress >= visual.warnAtFrac;
      drawRoundedRect(ctx, cx, y + Math.round(10 * s), cardW, Math.round(88 * s), Math.round(10 * s));
      ctx.fillStyle = item.ok ? 'rgba(74, 222, 156, 0.12)' : showWarn ? p.redSoft : p.surface;
      ctx.fill();
      ctx.strokeStyle = item.ok ? p.green : showWarn ? p.red : p.surfaceBorder;
      ctx.lineWidth = Math.max(1.6, 2 * s);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = item.ok ? p.green : showWarn ? p.red : p.ink;
      ctx.font = `700 ${Math.round(20 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        `${item.ok ? '✓ ' : showWarn ? '✗ ' : ''}${item.name}`,
        cx + cardW / 2,
        y + Math.round(52 * s)
      );
      ctx.font = `500 ${Math.round(13.5 * s)}px "Golos Text", sans-serif`;
      ctx.fillStyle = p.muted;
      ctx.fillText(
        item.ok ? 'Безопасное имя' : 'Подменит модуль Python!',
        cx + cardW / 2,
        y + Math.round(80 * s)
      );
      ctx.textAlign = 'left';
    });
    return;
  }

  if (visual.kind === 'errorArrows') {
    drawRoundedRect(ctx, x, y, w, h, Math.round(14 * s));
    ctx.fillStyle = p.termBg;
    ctx.fill();
    ctx.strokeStyle = p.red;
    ctx.lineWidth = Math.max(1.8, 2 * s);
    ctx.stroke();

    const fontPx = Math.round(22 * s);
    const lineH = Math.round(46 * s);
    ctx.font = `500 ${fontPx}px "JetBrains Mono", monospace`;

    visual.tracebackLines.forEach((line, idx) => {
      const ly = y + Math.round(54 * s) + idx * lineH;
      const isLineNum = idx === 1;
      const isLast = idx === visual.tracebackLines.length - 1;
      if (isLast && progress >= visual.bottomArrowFrac) {
        ctx.fillStyle = 'rgba(255, 107, 127, 0.2)';
        ctx.fillRect(x + Math.round(12 * s), ly - Math.round(28 * s), w - Math.round(24 * s), Math.round(38 * s));
      } else if (isLineNum && progress >= visual.lineArrowFrac) {
        ctx.fillStyle = p.blueGlow;
        ctx.fillRect(x + Math.round(12 * s), ly - Math.round(28 * s), w - Math.round(24 * s), Math.round(38 * s));
      }

      ctx.fillStyle = isLast ? p.red : isLineNum ? p.blue : '#cbd5f5';
      ctx.fillText(line, x + Math.round(24 * s), ly);

      if (isLast && progress >= visual.bottomArrowFrac) {
        ctx.fillStyle = p.red;
        ctx.textAlign = 'right';
        ctx.font = `700 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
        ctx.fillText('← 1. ЧТО случилось', x + w - Math.round(22 * s), ly);
        ctx.textAlign = 'left';
        ctx.font = `500 ${fontPx}px "JetBrains Mono", monospace`;
      }
      if (isLineNum && progress >= visual.lineArrowFrac) {
        ctx.fillStyle = p.blue;
        ctx.textAlign = 'right';
        ctx.font = `700 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
        ctx.fillText('← 2. ГДЕ ошибка', x + w - Math.round(22 * s), ly);
        ctx.textAlign = 'left';
        ctx.font = `500 ${fontPx}px "JetBrains Mono", monospace`;
      }
    });
    return;
  }

  if (visual.kind === 'rows') {
    const rowH = Math.min(Math.round(62 * s), Math.floor((h - Math.round(40 * s)) / Math.max(1, visual.rows.length)));
    const termW = Math.round(260 * s);

    visual.rows.forEach((row, idx) => {
      if (progress < row.showAtFrac) return;
      const alpha = easeOutCubic((progress - row.showAtFrac) / 0.1);
      const nextFrac = visual.rows[idx + 1]?.showAtFrac ?? 1.1;
      const isLatest = progress >= row.showAtFrac && progress < nextFrac;
      const ry = y + idx * rowH;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (isLatest) {
        drawRoundedRect(ctx, x, ry, w, rowH - Math.round(6 * s), Math.round(10 * s));
        ctx.fillStyle = p.blueGlow;
        ctx.fill();
        ctx.fillStyle = p.blue;
        ctx.fillRect(x, ry + Math.round(6 * s), Math.round(4 * s), rowH - Math.round(18 * s));
      } else {
        ctx.strokeStyle = p.surfaceBorder;
        ctx.lineWidth = Math.max(1, 1 * s);
        ctx.beginPath();
        ctx.moveTo(x, ry + rowH - Math.round(4 * s));
        ctx.lineTo(x + w, ry + rowH - Math.round(4 * s));
        ctx.stroke();
      }

      ctx.fillStyle = p.blue;
      ctx.font = `700 ${Math.round(22 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(row.term, x + Math.round(16 * s), ry + Math.round(rowH * 0.62));

      ctx.fillStyle = p.ink;
      ctx.font = `500 ${Math.round(20 * s)}px "Golos Text", sans-serif`;
      const descText = row.note ? `${row.desc} · ${row.note}` : row.desc;
      ctx.fillText(
        descText,
        x + termW,
        ry + Math.round(rowH * 0.62),
        w - termW - Math.round(14 * s)
      );
      ctx.restore();
    });

    if (visual.footerNote && progress > 0.78) {
      const fy = y + visual.rows.length * rowH + Math.round(16 * s);
      drawRoundedRect(ctx, x, fy, w, Math.round(46 * s), Math.round(10 * s));
      ctx.fillStyle = p.blueGlow;
      ctx.fill();
      ctx.strokeStyle = p.blue;
      ctx.stroke();
      ctx.fillStyle = p.ink;
      ctx.font = `600 ${Math.round(19 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(visual.footerNote, x + Math.round(18 * s), fy + Math.round(30 * s));
    }
  }
}

/**
 * Main deterministic dynamic live-coding frame renderer for all 48 slides.
 */
export function renderDynamicSlideFrame(params: DynamicRenderParams): void {
  const {
    ctx,
    width,
    height,
    slide,
    slideProgress,
    courseProgress,
    activeCue,
    theme,
    burnSubtitles,
    showProgressBar,
  } = params;

  const scene = params.scene ?? getVideoScene(slide.id);
  const slideDurationSec = Math.max(2, params.slideDurationSec ?? 16);
  const elapsedSec = clamp(slideProgress) * slideDurationSec;

  const p = theme === 'dark' ? DARK_THEME : LIGHT_THEME;
  const s = width / 1280; // 1.0 at 720p, 1.5 at 1080p

  // 1. Background + subtle 22px notebook grid
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  const gridStep = Math.round(22 * s);
  ctx.strokeStyle = p.grid;
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.beginPath();
  for (let gx = 0; gx <= width; gx += gridStep) {
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
  }
  for (let gy = 0; gy <= height; gy += gridStep) {
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
  }
  ctx.stroke();

  // Top course progress bar
  if (showProgressBar) {
    ctx.fillStyle = p.surfaceBorder;
    ctx.fillRect(0, 0, width, Math.round(4 * s));
    ctx.fillStyle = p.blue;
    ctx.fillRect(0, 0, Math.round(width * clamp(courseProgress)), Math.round(4 * s));
  }

  // 2. Smooth Zoom + 250ms Sharp Slide Transition
  const zoom = computeZoomTransform(scene.zooms, slideProgress);
  const transitionX = computeSlideTransitionX(elapsedSec, width);

  ctx.save();
  ctx.translate(transitionX, 0);
  if (zoom.scale > 1.001) {
    const fx = zoom.focusX * width;
    const fy = zoom.focusY * height;
    ctx.translate(fx, fy);
    ctx.scale(zoom.scale, zoom.scale);
    ctx.translate(-fx, -fy);
  }

  const padX = Math.round(56 * s);
  const contentW = width - padX * 2;
  const headerY = Math.round(46 * s);

  // Corner slide index (`5 · 3`)
  ctx.fillStyle = p.muted;
  ctx.textAlign = 'right';
  ctx.font = `600 ${Math.round(16 * s)}px "JetBrains Mono", monospace`;
  ctx.fillText(scene.cornerLabel, width - padX, headerY);
  ctx.textAlign = 'left';

  // Section kicker + crisp slide title
  ctx.fillStyle = p.blue;
  ctx.font = `600 ${Math.round(15 * s)}px "Golos Text", system-ui, sans-serif`;
  const kicker =
    slide.topicNumber === 0
      ? 'Курс Python · уровень 1'
      : slide.topicNumber === 11
        ? 'Итоги курса'
        : `Раздел ${slide.topicNumber} · ${slide.topicTitle}`;
  ctx.fillText(kicker, padX, headerY);

  ctx.fillStyle = p.ink;
  ctx.font = `600 ${Math.round(31 * s)}px "Unbounded", "Golos Text", sans-serif`;
  ctx.fillText(slide.title, padX, headerY + Math.round(42 * s), contentW - Math.round(110 * s));

  const stageTop = headerY + Math.round(64 * s);
  const stageBottom = burnSubtitles ? height - Math.round(108 * s) : height - Math.round(36 * s);
  const stageH = stageBottom - stageTop;

  // 3. Template-Driven Main Stage
  if (scene.template === 'intro') {
    const leftW = Math.round(contentW * 0.52);
    const rightX = padX + leftW + Math.round(24 * s);
    const rightW = contentW - leftW - Math.round(24 * s);

    const typing = computeTypingState(
      scene.codeLines,
      slideProgress,
      scene.typeStartFrac,
      scene.typeEndFrac
    );
    const hl = computeActiveHighlight(scene.highlights, slideProgress);

    drawCodeEditor({
      ctx,
      p,
      x: padX,
      y: stageTop,
      w: leftW,
      h: Math.round(stageH * 0.56),
      s,
      width,
      fileName: scene.fileName,
      allLines: scene.codeLines ?? [],
      typing,
      highlightLines: hl,
      elapsedSec,
    });

    const robotState = computeRobotAnimationState(
      scene.robotScenarioId,
      slideProgress,
      slideDurationSec,
      scene.robotStartFrac
    );
    if (robotState) {
      drawRobotGridPanel({
        ctx,
        p,
        x: rightX,
        y: stageTop,
        w: rightW,
        h: Math.round(stageH * 0.78),
        s,
        robotState,
      });
    }

    if (scene.accentNote && slideProgress >= scene.accentNote.showAtFrac) {
      const aAlpha = easeOutCubic((slideProgress - scene.accentNote.showAtFrac) / 0.1);
      const ny = stageTop + Math.round(stageH * 0.62);
      ctx.save();
      ctx.globalAlpha = aAlpha;
      drawRoundedRect(ctx, padX, ny, leftW, Math.round(92 * s), Math.round(12 * s));
      ctx.fillStyle = p.redSoft;
      ctx.fill();
      ctx.strokeStyle = p.red;
      ctx.lineWidth = Math.max(1.2, 1.5 * s);
      ctx.stroke();
      ctx.fillStyle = p.red;
      ctx.font = `700 ${Math.round(15 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.accentNote.label, padX + Math.round(16 * s), ny + Math.round(28 * s));
      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(15.5 * s)}px "Golos Text", sans-serif`;
      const lines = wrapText(ctx, scene.accentNote.text, leftW - Math.round(32 * s));
      lines.slice(0, 2).forEach((l, li) => {
        ctx.fillText(l, padX + Math.round(16 * s), ny + Math.round(54 * s) + li * Math.round(22 * s));
      });
      ctx.restore();
    }
  } else if (scene.template === 'outro') {
    const cols = 5;
    const rows = 2;
    const gap = Math.round(14 * s);
    const cardW = Math.floor((contentW - gap * (cols - 1)) / cols);
    const cardH = Math.round(132 * s);
    const litCount = Math.min(
      COURSE_TOPICS.length,
      Math.max(1, Math.ceil((slideProgress / 0.68) * COURSE_TOPICS.length))
    );

    COURSE_TOPICS.forEach((topic, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = padX + col * (cardW + gap);
      const cy = stageTop + Math.round(20 * s) + row * (cardH + gap);
      const isLit = idx < litCount;
      const isCurrent = idx === litCount - 1;

      drawRoundedRect(ctx, cx, cy, cardW, cardH, Math.round(12 * s));
      ctx.fillStyle = isCurrent ? p.blueGlow : p.surface;
      ctx.fill();
      ctx.strokeStyle = isLit ? p.blue : p.surfaceBorder;
      ctx.lineWidth = Math.max(1.2, (isCurrent ? 2.4 : 1.4) * s);
      ctx.stroke();

      ctx.save();
      ctx.globalAlpha = isLit ? 1 : 0.35;
      ctx.fillStyle = p.blue;
      ctx.font = `700 ${Math.round(18 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(String(topic.number).padStart(2, '0'), cx + Math.round(14 * s), cy + Math.round(32 * s));

      ctx.fillStyle = p.ink;
      ctx.font = `600 ${Math.round(15.5 * s)}px "Golos Text", sans-serif`;
      const tLines = wrapText(ctx, topic.title, cardW - Math.round(28 * s));
      tLines.slice(0, 2).forEach((l, li) => {
        ctx.fillText(l, cx + Math.round(14 * s), cy + Math.round(62 * s) + li * Math.round(21 * s));
      });
      ctx.restore();
    });
  } else if (scene.template === 'robot') {
    const leftW = Math.round(contentW * 0.49);
    const rightX = padX + leftW + Math.round(22 * s);
    const rightW = contentW - leftW - Math.round(22 * s);

    const typing = computeTypingState(
      scene.codeLines,
      slideProgress,
      scene.typeStartFrac,
      scene.typeEndFrac
    );
    const robotState = computeRobotAnimationState(
      scene.robotScenarioId,
      slideProgress,
      slideDurationSec,
      scene.robotStartFrac
    );

    const execLineSet =
      robotState && typing.completed && robotState.current.line > 0
        ? new Set<number>([robotState.current.line])
        : computeActiveHighlight(scene.highlights, slideProgress);

    drawCodeEditor({
      ctx,
      p,
      x: padX,
      y: stageTop,
      w: leftW,
      h: Math.round(stageH * 0.92),
      s,
      width,
      fileName: scene.fileName,
      allLines: scene.codeLines ?? [],
      typing,
      highlightLines: execLineSet,
      elapsedSec,
      compactFont: true,
    });

    if (robotState) {
      drawRobotGridPanel({
        ctx,
        p,
        x: rightX,
        y: stageTop,
        w: rightW,
        h: Math.round(stageH * (scene.accentNote ? 0.72 : 0.92)),
        s,
        robotState,
      });
    }

    if (scene.accentNote && slideProgress >= scene.accentNote.showAtFrac) {
      const ny = stageTop + Math.round(stageH * 0.76);
      drawRoundedRect(ctx, rightX, ny, rightW, Math.round(82 * s), Math.round(12 * s));
      ctx.fillStyle = p.blueGlow;
      ctx.fill();
      ctx.strokeStyle = p.blue;
      ctx.stroke();
      ctx.fillStyle = p.blue;
      ctx.font = `700 ${Math.round(14.5 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.accentNote.label, rightX + Math.round(16 * s), ny + Math.round(26 * s));
      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(15 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(
        scene.accentNote.text,
        rightX + Math.round(16 * s),
        ny + Math.round(54 * s),
        rightW - Math.round(32 * s)
      );
    }
  } else if (scene.template === 'comparison' && scene.comparisons) {
    const cols = scene.comparisons.length;
    const gap = Math.round(18 * s);
    const colW = Math.floor((contentW - gap * (cols - 1)) / cols);
    const hasTerminal = Boolean(scene.terminal);
    const cardH = Math.round(stageH * (hasTerminal ? 0.52 : 0.68));
    const codeFont = computeCodeFontSizePx(width, true);

    scene.comparisons.forEach((item, idx) => {
      if (slideProgress < item.showAtFrac) return;
      const alpha = easeOutCubic((slideProgress - item.showAtFrac) / 0.12);
      const slideUp = Math.round((1 - alpha) * 20 * s);
      const cx = padX + idx * (colW + gap);
      const cy = stageTop + slideUp;

      ctx.save();
      ctx.globalAlpha = alpha;
      drawRoundedRect(ctx, cx, cy, colW, cardH, Math.round(14 * s));
      ctx.fillStyle = p.editorBg;
      ctx.fill();
      ctx.strokeStyle = item.isError
        ? p.red
        : item.highlight
          ? p.blue
          : p.surfaceBorder;
      ctx.lineWidth = Math.max(1.6, (item.highlight || item.isError ? 2.6 : 1.4) * s);
      ctx.stroke();

      // Column title
      ctx.fillStyle = item.isError ? p.red : item.highlight ? p.blue : '#94a5c6';
      ctx.font = `700 ${Math.round(18 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(item.label, cx + Math.round(18 * s), cy + Math.round(32 * s));

      if (item.resultTag) {
        ctx.textAlign = 'right';
        ctx.fillStyle = item.isError ? p.red : p.green;
        ctx.font = `700 ${Math.round(16 * s)}px "JetBrains Mono", monospace`;
        ctx.fillText(item.resultTag, cx + colW - Math.round(18 * s), cy + Math.round(32 * s));
        ctx.textAlign = 'left';
      }

      // Code inside column
      ctx.font = `400 ${Math.round(codeFont * 0.92)}px "JetBrains Mono", monospace`;
      const lines = item.code.split('\n');
      const lH = Math.round(codeFont * 1.42);
      lines.forEach((line, li) => {
        let tx = cx + Math.round(18 * s);
        const by = cy + Math.round(72 * s) + li * lH;
        for (const tok of tokenizePythonLine(line)) {
          ctx.fillStyle = tok.color;
          ctx.fillText(tok.text, tx, by);
          tx += ctx.measureText(tok.text).width;
        }
      });
      ctx.restore();
    });

    if (scene.terminal) {
      const termState = computeTerminalState(scene.terminal, slideProgress, slideDurationSec);
      const termY = stageTop + cardH + Math.round(18 * s);
      const termH = stageBottom - termY;
      drawTerminalWindow({
        ctx,
        p,
        x: padX,
        y: termY,
        w: contentW,
        h: Math.max(Math.round(140 * s), termH),
        s,
        terminal: scene.terminal,
        termState,
        elapsedSec,
      });
    } else if (scene.accentNote && slideProgress >= scene.accentNote.showAtFrac) {
      const ny = stageTop + cardH + Math.round(18 * s);
      drawRoundedRect(ctx, padX, ny, contentW, Math.round(84 * s), Math.round(12 * s));
      ctx.fillStyle = p.redSoft;
      ctx.fill();
      ctx.strokeStyle = p.red;
      ctx.stroke();
      ctx.fillStyle = p.red;
      ctx.font = `700 ${Math.round(16 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.accentNote.label, padX + Math.round(18 * s), ny + Math.round(30 * s));
      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.accentNote.text, padX + Math.round(18 * s), ny + Math.round(60 * s));
    }
  } else if (scene.template === 'visual' && scene.visual) {
    const hasCode = Boolean(scene.codeLines && scene.codeLines.length > 0);
    const hasTerminal = Boolean(scene.terminal);

    if (!hasCode) {
      const visH = hasTerminal ? Math.round(stageH * 0.64) : Math.round(stageH * 0.84);
      drawVisualDiagram({
        ctx,
        p,
        visual: scene.visual,
        x: padX,
        y: stageTop,
        w: contentW,
        h: visH,
        s,
        progress: slideProgress,
      });

      if (scene.terminal) {
        const termState = computeTerminalState(scene.terminal, slideProgress, slideDurationSec);
        drawTerminalWindow({
          ctx,
          p,
          x: padX,
          y: stageTop + visH + Math.round(14 * s),
          w: contentW,
          h: stageBottom - (stageTop + visH + Math.round(14 * s)),
          s,
          terminal: scene.terminal,
          termState,
          elapsedSec,
        });
      } else if (scene.accentNote && slideProgress >= scene.accentNote.showAtFrac) {
        const ny = stageTop + visH + Math.round(12 * s);
        drawRoundedRect(ctx, padX, ny, contentW, Math.round(72 * s), Math.round(12 * s));
        ctx.fillStyle = scene.accentNote.tone === 'red' ? p.redSoft : p.blueGlow;
        ctx.fill();
        ctx.strokeStyle = scene.accentNote.tone === 'red' ? p.red : p.blue;
        ctx.stroke();
        ctx.fillStyle = scene.accentNote.tone === 'red' ? p.red : p.blue;
        ctx.font = `700 ${Math.round(15 * s)}px "Golos Text", sans-serif`;
        ctx.fillText(scene.accentNote.label, padX + Math.round(16 * s), ny + Math.round(26 * s));
        ctx.fillStyle = p.ink;
        ctx.font = `400 ${Math.round(16 * s)}px "Golos Text", sans-serif`;
        ctx.fillText(
          scene.accentNote.text,
          padX + Math.round(16 * s),
          ny + Math.round(54 * s),
          contentW - Math.round(32 * s)
        );
      }
    } else {
      // Split vertically: Code top (or left) + Visual diagram + Terminal bottom
      const typing = computeTypingState(
        scene.codeLines,
        slideProgress,
        scene.typeStartFrac,
        scene.typeEndFrac
      );
      const hl = computeActiveHighlight(scene.highlights, slideProgress);

      const codeH = Math.round(stageH * (hasTerminal ? 0.42 : 0.52));
      drawCodeEditor({
        ctx,
        p,
        x: padX,
        y: stageTop,
        w: hasTerminal ? Math.round(contentW * 0.56) : contentW,
        h: codeH,
        s,
        width,
        fileName: scene.fileName,
        allLines: scene.codeLines ?? [],
        typing,
        highlightLines: hl,
        elapsedSec,
        compactFont: true,
      });

      if (scene.terminal) {
        const termState = computeTerminalState(scene.terminal, slideProgress, slideDurationSec);
        const tx = padX + Math.round(contentW * 0.58);
        const tw = contentW - Math.round(contentW * 0.58);
        drawTerminalWindow({
          ctx,
          p,
          x: tx,
          y: stageTop,
          w: tw,
          h: codeH,
          s,
          terminal: scene.terminal,
          termState,
          elapsedSec,
        });
      }

      const visY = stageTop + codeH + Math.round(18 * s);
      drawVisualDiagram({
        ctx,
        p,
        visual: scene.visual,
        x: padX,
        y: visY,
        w: contentW,
        h: stageBottom - visY,
        s,
        progress: slideProgress,
      });
    }
  } else {
    // Template A ('code') and Template E ('error')
    const typing = computeTypingState(
      scene.codeLines,
      slideProgress,
      scene.typeStartFrac,
      scene.typeEndFrac
    );
    const hl = computeActiveHighlight(scene.highlights, slideProgress);
    const hasTerminal = Boolean(scene.terminal);
    const hasSideVisual = Boolean(scene.visual);

    const editorW = hasSideVisual ? Math.round(contentW * 0.58) : contentW;
    const editorH = Math.round(stageH * (hasTerminal ? 0.54 : 0.85));

    drawCodeEditor({
      ctx,
      p,
      x: padX,
      y: stageTop,
      w: editorW,
      h: editorH,
      s,
      width,
      fileName: scene.fileName,
      allLines: scene.codeLines ?? [],
      typing,
      highlightLines: hl,
      elapsedSec,
      compactFont: (scene.codeLines?.length ?? 0) >= 7,
    });

    if (hasSideVisual && scene.visual) {
      const vx = padX + editorW + Math.round(20 * s);
      const vw = contentW - editorW - Math.round(20 * s);
      drawVisualDiagram({
        ctx,
        p,
        visual: scene.visual,
        x: vx,
        y: stageTop + Math.round(20 * s),
        w: vw,
        h: Math.round(126 * s),
        s,
        progress: slideProgress,
      });
    }

    if (scene.terminal) {
      const termState = computeTerminalState(scene.terminal, slideProgress, slideDurationSec);
      const termY = stageTop + editorH + Math.round(16 * s);
      const termH = stageBottom - termY;
      drawTerminalWindow({
        ctx,
        p,
        x: padX,
        y: termY,
        w: contentW,
        h: Math.max(Math.round(140 * s), termH),
        s,
        terminal: scene.terminal,
        termState,
        elapsedSec,
      });
    }

    // Optional compact JS/PHP comparison ribbon at bottom-right if present
    if (scene.comparisons && scene.comparisons.length > 0) {
      const visibleComp = scene.comparisons.filter((c) => slideProgress >= c.showAtFrac);
      if (visibleComp.length > 0) {
        const ribbonW = Math.round(contentW * 0.44);
        const ribbonX = padX + contentW - ribbonW;
        const ribbonY = stageTop + Math.round(14 * s);
        visibleComp.forEach((c, idx) => {
          const ry = ribbonY + idx * Math.round(54 * s);
          drawRoundedRect(ctx, ribbonX, ry, ribbonW, Math.round(46 * s), Math.round(9 * s));
          ctx.fillStyle = p.surface;
          ctx.fill();
          ctx.strokeStyle = c.highlight ? p.blue : p.surfaceBorder;
          ctx.stroke();

          ctx.fillStyle = c.highlight ? p.blue : p.muted;
          ctx.font = `700 ${Math.round(13.5 * s)}px "Golos Text", sans-serif`;
          ctx.fillText(c.label, ribbonX + Math.round(12 * s), ry + Math.round(28 * s));

          ctx.fillStyle = p.ink;
          ctx.font = `400 ${Math.round(14.5 * s)}px "JetBrains Mono", monospace`;
          ctx.fillText(
            c.code,
            ribbonX + Math.round(78 * s),
            ry + Math.round(28 * s),
            ribbonW - Math.round(90 * s)
          );
        });
      }
    }
    // Optional accent note banner (e.g. red "Важно" callout on slide 1.3)
    if (scene.accentNote && slideProgress >= scene.accentNote.showAtFrac && !scene.fixNote) {
      const aAlpha = easeOutCubic((slideProgress - scene.accentNote.showAtFrac) / 0.1);
      ctx.save();
      ctx.globalAlpha = aAlpha;
      const nw = Math.round(contentW * 0.56);
      const nh = Math.round(68 * s);
      const nx = padX + contentW - nw - Math.round(14 * s);
      const ny = stageTop + editorH - nh - Math.round(14 * s);
      const isRed = scene.accentNote.tone === 'red';
      drawRoundedRect(ctx, nx, ny, nw, nh, Math.round(10 * s));
      ctx.fillStyle = isRed ? 'rgba(65, 20, 32, 0.94)' : p.blueGlow;
      ctx.fill();
      ctx.strokeStyle = isRed ? p.red : p.blue;
      ctx.lineWidth = Math.max(1.4, 1.6 * s);
      ctx.stroke();
      ctx.fillStyle = isRed ? p.red : p.blue;
      ctx.font = `700 ${Math.round(14 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.accentNote.label, nx + Math.round(14 * s), ny + Math.round(24 * s));
      ctx.fillStyle = '#f8fafc';
      ctx.font = `400 ${Math.round(14.5 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(
        scene.accentNote.text,
        nx + Math.round(14 * s),
        ny + Math.round(49 * s),
        nw - Math.round(28 * s)
      );
      ctx.restore();
    }
  }

  // Green Fix Badge (Template E / Comparison) — placed in guaranteed collision-free space
  if (scene.fixNote && slideProgress >= scene.fixNote.showAtFrac) {
    const fAlpha = easeOutCubic((slideProgress - scene.fixNote.showAtFrac) / 0.1);
    ctx.save();
    ctx.globalAlpha = fAlpha;
    const hasSideVisual = Boolean(scene.visual) && scene.template === 'error';
    const editorW = Math.round(contentW * 0.58);
    const fw = hasSideVisual
      ? contentW - editorW - Math.round(20 * s)
      : Math.round(580 * s);
    const fh = hasSideVisual ? Math.round(74 * s) : Math.round(48 * s);
    const fx = hasSideVisual
      ? padX + editorW + Math.round(20 * s)
      : width - padX - fw - Math.round(14 * s);
    const fy = hasSideVisual
      ? stageTop + Math.round(160 * s)
      : stageTop + Math.round(stageH * 0.52) - fh - Math.round(14 * s);

    drawRoundedRect(ctx, fx, fy, fw, fh, Math.round(10 * s));
    ctx.fillStyle = p.greenSoft;
    ctx.fill();
    ctx.strokeStyle = p.green;
    ctx.lineWidth = Math.max(1.5, 1.8 * s);
    ctx.stroke();

    if (hasSideVisual) {
      ctx.fillStyle = '#a7f3d0';
      ctx.font = `700 ${Math.round(14 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.fixNote.label, fx + Math.round(16 * s), fy + Math.round(26 * s));
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.round(16 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        scene.fixNote.code,
        fx + Math.round(16 * s),
        fy + Math.round(54 * s),
        fw - Math.round(32 * s)
      );
    } else {
      ctx.fillStyle = '#a7f3d0';
      ctx.font = `700 ${Math.round(14.5 * s)}px "Golos Text", sans-serif`;
      const lbl = `${scene.fixNote.label}: `;
      ctx.fillText(lbl, fx + Math.round(14 * s), fy + Math.round(30 * s));
      const lw = ctx.measureText(lbl).width;
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
      ctx.fillText(
        scene.fixNote.code,
        fx + Math.round(14 * s) + lw,
        fy + Math.round(30 * s),
        fw - lw - Math.round(24 * s)
      );
    }
    ctx.restore();
  }

  ctx.restore(); // End zoom + slide-shift transform

  // 4. Optional Zoom Callout Badge (unscaled so it stays razor-sharp)
  if (zoom.callout) {
    ctx.font = `600 ${Math.round(16 * s)}px "Golos Text", sans-serif`;
    const bw = ctx.measureText(zoom.callout).width + Math.round(34 * s);
    const bh = Math.round(38 * s);
    const bx = width - padX - bw;
    const by = Math.round(64 * s);
    drawRoundedRect(ctx, bx, by, bw, bh, Math.round(9 * s));
    ctx.fillStyle = p.blue;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(zoom.callout, bx + Math.round(17 * s), by + Math.round(25 * s));
  }

  // 5. Template F: Green «Новичку» Slide-Up Banner (exact 4-second presence)
  if (scene.tip) {
    const tipState = computeTipBannerState(scene.tip, slideProgress, slideDurationSec);
    if (tipState.visible) {
      const bannerH = Math.round(74 * s);
      const baseBottom = burnSubtitles ? height - Math.round(108 * s) : height - Math.round(26 * s);
      const slideOffset = Math.round((1 - tipState.slideRatio) * (bannerH + 36 * s));
      const by = baseBottom - bannerH + slideOffset;

      ctx.save();
      ctx.globalAlpha = tipState.slideRatio;
      drawRoundedRect(ctx, padX, by, contentW, bannerH, Math.round(12 * s));
      ctx.fillStyle = p.greenSoft;
      ctx.fill();
      ctx.strokeStyle = p.green;
      ctx.lineWidth = Math.max(1.8, 2 * s);
      ctx.stroke();

      ctx.fillStyle = '#a7f3d0';
      ctx.font = `700 ${Math.round(14.5 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(scene.tip.label, padX + Math.round(18 * s), by + Math.round(26 * s));

      ctx.fillStyle = '#ffffff';
      ctx.font = `500 ${Math.round(17 * s)}px "Golos Text", sans-serif`;
      ctx.fillText(
        scene.tip.text,
        padX + Math.round(18 * s),
        by + Math.round(54 * s),
        contentW - Math.round(36 * s)
      );
      ctx.restore();
    }
  }

  // 6. Optional Burned-in Subtitles Bar (off by default per TZ; toggleable)
  if (burnSubtitles && activeCue && activeCue.text.trim()) {
    ctx.font = `500 ${Math.round(22 * s)}px "Golos Text", system-ui, sans-serif`;
    const maxSubW = width - Math.round(160 * s);
    const subLines = wrapText(ctx, activeCue.text, maxSubW).slice(0, 2);
    const lineH = Math.round(30 * s);
    const padV = Math.round(12 * s);
    const padH = Math.round(24 * s);
    const longestW = Math.max(...subLines.map((l) => ctx.measureText(l).width));
    const boxW = Math.min(maxSubW + padH * 2, longestW + padH * 2);
    const boxH = subLines.length * lineH + padV * 2;
    const bx = Math.round((width - boxW) / 2);
    const by = height - boxH - Math.round(22 * s);

    drawRoundedRect(ctx, bx, by, boxW, boxH, Math.round(12 * s));
    ctx.fillStyle = p.subBg;
    ctx.fill();

    ctx.fillStyle = p.subText;
    ctx.textAlign = 'center';
    subLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, by + padV + Math.round(22 * s) + idx * lineH);
    });
    ctx.textAlign = 'left';
  }
}
