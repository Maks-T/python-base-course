import { getRobotScenario } from '../data/robotScenarios';
import { runRobotScenario } from './robotEngine';
import type { CourseSlide, SubtitleCue } from '../types/course';

export interface CanvasRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  slide: CourseSlide;
  slideProgress: number; // 0..1 inside this slide
  courseProgress: number; // 0..1 across export
  activeCue: SubtitleCue | null;
  theme: 'light' | 'dark';
  burnSubtitles: boolean;
  showProgressBar: boolean;
}

interface Palette {
  bg: string;
  surface: string;
  code: string;
  ink: string;
  muted: string;
  line: string;
  grid: string;
  blue: string;
  red: string;
  redSoft: string;
  redLine: string;
  green: string;
  greenSoft: string;
  greenLine: string;
  comment: string;
  subBg: string;
  subText: string;
}

const LIGHT_PALETTE: Palette = {
  bg: '#ffffff',
  surface: '#f4f7fc',
  code: '#eff3fa',
  ink: '#13203a',
  muted: '#52607a',
  line: '#d6dfed',
  grid: '#e6eef9',
  blue: '#2457c5',
  red: '#c92239',
  redSoft: '#fdf0f2',
  redLine: '#f1c6cd',
  green: '#187344',
  greenSoft: '#edf8f2',
  greenLine: '#bfe3cf',
  comment: '#62728f',
  subBg: 'rgba(15, 22, 38, 0.88)',
  subText: '#f8fafc',
};

const DARK_PALETTE: Palette = {
  bg: '#0f1626',
  surface: '#162036',
  code: '#0b1120',
  ink: '#e8edf7',
  muted: '#98a6c1',
  line: '#283654',
  grid: '#18243c',
  blue: '#7aa5ff',
  red: '#ff7586',
  redSoft: '#2a1721',
  redLine: '#5b2a3b',
  green: '#5fd39a',
  greenSoft: '#132a23',
  greenLine: '#245946',
  comment: '#8295b7',
  subBg: 'rgba(7, 11, 20, 0.92)',
  subText: '#f8fafc',
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function wrapCanvasText(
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

/**
 * Draws a single 16:9 HD video frame of a CourseSlide with burned-in SRT subtitles
 * and optional animated Robot grid progress.
 */
export function renderSlideFrame(params: CanvasRenderParams): void {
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

  const p = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const s = width / 1280; // scale factor relative to 720p baseline (1.5 for 1080p)

  // 1. Background & subtle squared notebook grid
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  const gridStep = Math.round(28 * s);
  ctx.strokeStyle = p.grid;
  ctx.lineWidth = Math.max(1, 1 * s);
  ctx.beginPath();
  for (let x = 0; x <= width; x += gridStep) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y <= height; y += gridStep) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Subtle notebook red vertical margin line on the left
  const marginLineX = Math.round(64 * s);
  ctx.strokeStyle = p.red;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.beginPath();
  ctx.moveTo(marginLineX, 0);
  ctx.lineTo(marginLineX, height);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 2. Top progress bar
  if (showProgressBar) {
    ctx.fillStyle = p.line;
    ctx.fillRect(0, 0, width, Math.round(5 * s));
    ctx.fillStyle = p.blue;
    ctx.fillRect(
      0,
      0,
      Math.round(width * Math.max(0, Math.min(1, courseProgress))),
      Math.round(5 * s)
    );
  }

  // Smooth fade-in at slide start
  const fadeAlpha = Math.min(1, slideProgress * 12 + 0.18);
  ctx.save();
  ctx.globalAlpha = fadeAlpha;

  const padX = Math.round(92 * s);
  const topY = Math.round(48 * s);
  const hasRobot = Boolean(slide.robotScenarioId);
  const contentWidth = hasRobot
    ? Math.round(width * 0.56)
    : width - padX * 2;

  // 3. Header kicker (section + slide number)
  ctx.fillStyle = p.red;
  ctx.font = `600 ${Math.round(15 * s)}px "Golos Text", system-ui, sans-serif`;
  const kicker =
    slide.topicNumber === 0
      ? 'Вступление · Курс Python, уровень 1'
      : slide.topicNumber === 11
        ? 'Заключение · Курс Python, уровень 1'
        : `Раздел ${slide.topicNumber} · ${slide.topicTitle} · слайд ${slide.slideIndexInTopic} из ${slide.totalSlidesInTopic}`;
  ctx.fillText(kicker, padX, topY);

  // Top-right course label
  ctx.fillStyle = p.muted;
  ctx.textAlign = 'right';
  ctx.font = `500 ${Math.round(14 * s)}px "JetBrains Mono", monospace`;
  ctx.fillText(`${slide.segmentIndex + 1} / 48`, width - Math.round(56 * s), topY);
  ctx.textAlign = 'left';

  // 4. Slide Title
  let cursorY = topY + Math.round(44 * s);
  ctx.fillStyle = p.ink;
  ctx.font = `600 ${Math.round(32 * s)}px "Unbounded", "Golos Text", sans-serif`;
  const titleLines = wrapCanvasText(ctx, slide.title, contentWidth);
  for (const line of titleLines) {
    ctx.fillText(line, padX, cursorY);
    cursorY += Math.round(42 * s);
  }

  if (slide.subtitle) {
    ctx.fillStyle = p.muted;
    ctx.font = `500 ${Math.round(17 * s)}px "Golos Text", system-ui, sans-serif`;
    const subLines = wrapCanvasText(ctx, slide.subtitle, contentWidth);
    for (const line of subLines) {
      ctx.fillText(line, padX, cursorY);
      cursorY += Math.round(24 * s);
    }
  }

  cursorY += Math.round(10 * s);
  const maxContentY = burnSubtitles ? height - Math.round(118 * s) : height - Math.round(44 * s);

  // 5. Render Slide Blocks
  for (const block of slide.blocks) {
    if (cursorY > maxContentY - Math.round(24 * s)) break;

    if (block.type === 'paragraph') {
      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(18 * s)}px "Golos Text", system-ui, sans-serif`;
      const lines = wrapCanvasText(ctx, block.text, contentWidth);
      for (const line of lines) {
        if (cursorY > maxContentY) break;
        ctx.fillText(line, padX, cursorY);
        cursorY += Math.round(26 * s);
      }
      cursorY += Math.round(10 * s);
    } else if (block.type === 'subheading') {
      ctx.fillStyle = p.blue;
      ctx.font = `600 ${Math.round(18 * s)}px "Golos Text", system-ui, sans-serif`;
      ctx.fillText(block.text, padX, cursorY);
      cursorY += Math.round(26 * s);
    } else if (block.type === 'code') {
      const codeLines = block.code.split('\n');
      const lineH = Math.round(23 * s);
      const boxPad = Math.round(14 * s);
      const boxH = codeLines.length * lineH + boxPad * 2;
      drawRoundedRect(ctx, padX, cursorY - Math.round(14 * s), contentWidth, boxH, Math.round(10 * s));
      ctx.fillStyle = p.code;
      ctx.fill();
      ctx.strokeStyle = p.line;
      ctx.lineWidth = Math.max(1, 1.2 * s);
      ctx.stroke();

      ctx.font = `400 ${Math.round(16 * s)}px "JetBrains Mono", monospace`;
      let cy = cursorY - Math.round(14 * s) + boxPad + Math.round(15 * s);
      for (const codeLine of codeLines) {
        const hashIdx = codeLine.indexOf('#');
        if (hashIdx >= 0) {
          const mainPart = codeLine.slice(0, hashIdx);
          const commentPart = codeLine.slice(hashIdx);
          ctx.fillStyle = p.ink;
          ctx.fillText(mainPart, padX + boxPad, cy);
          const offsetW = ctx.measureText(mainPart).width;
          ctx.fillStyle = p.comment;
          ctx.fillText(commentPart, padX + boxPad + offsetW, cy);
        } else {
          ctx.fillStyle = p.ink;
          ctx.fillText(codeLine, padX + boxPad, cy);
        }
        cy += lineH;
      }
      cursorY += boxH + Math.round(12 * s);
    } else if (block.type === 'comparison') {
      const cols = block.items.length;
      const gap = Math.round(12 * s);
      const colW = Math.floor((contentWidth - gap * (cols - 1)) / cols);
      const maxLines = Math.max(
        ...block.items.map((item) => item.code.split('\n').length)
      );
      const lineH = Math.round(21 * s);
      const boxH = Math.round(40 * s) + maxLines * lineH + Math.round(14 * s);

      block.items.forEach((item, idx) => {
        const bx = padX + idx * (colW + gap);
        const by = cursorY - Math.round(14 * s);
        drawRoundedRect(ctx, bx, by, colW, boxH, Math.round(10 * s));
        ctx.fillStyle = p.surface;
        ctx.fill();
        ctx.strokeStyle = p.line;
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.stroke();

        ctx.fillStyle = item.label === 'Python' ? p.blue : p.muted;
        ctx.font = `600 ${Math.round(14 * s)}px "Golos Text", system-ui, sans-serif`;
        ctx.fillText(item.label, bx + Math.round(14 * s), by + Math.round(24 * s));

        ctx.fillStyle = p.ink;
        ctx.font = `400 ${Math.round(14.5 * s)}px "JetBrains Mono", monospace`;
        item.code.split('\n').forEach((line, li) => {
          ctx.fillText(
            line,
            bx + Math.round(14 * s),
            by + Math.round(48 * s) + li * lineH
          );
        });
      });

      cursorY += boxH + Math.round(12 * s);
    } else if (block.type === 'rows') {
      const rowH = Math.round(38 * s);
      const termW = Math.round(200 * s);
      for (const row of block.rows) {
        if (cursorY + rowH > maxContentY) break;
        const ry = cursorY - Math.round(14 * s);
        ctx.strokeStyle = p.line;
        ctx.lineWidth = Math.max(1, 1 * s);
        ctx.beginPath();
        ctx.moveTo(padX, ry + rowH);
        ctx.lineTo(padX + contentWidth, ry + rowH);
        ctx.stroke();

        ctx.fillStyle = p.blue;
        ctx.font = `600 ${Math.round(15 * s)}px "JetBrains Mono", monospace`;
        ctx.fillText(row.term, padX, ry + Math.round(24 * s));

        ctx.fillStyle = p.ink;
        ctx.font = `400 ${Math.round(15.5 * s)}px "Golos Text", system-ui, sans-serif`;
        const descText = row.note ? `${row.desc} · ${row.note}` : row.desc;
        ctx.fillText(descText, padX + termW, ry + Math.round(24 * s), contentWidth - termW);

        cursorY += rowH;
      }
      cursorY += Math.round(14 * s);
    } else if (block.type === 'cells') {
      const cellSize = Math.round(52 * s);
      const gap = Math.round(10 * s);
      const baseY = cursorY - Math.round(6 * s);

      block.cells.forEach((cell, idx) => {
        const cx = padX + idx * (cellSize + gap);
        if (cell.topLabel) {
          ctx.fillStyle = p.muted;
          ctx.textAlign = 'center';
          ctx.font = `500 ${Math.round(13 * s)}px "JetBrains Mono", monospace`;
          ctx.fillText(cell.topLabel, cx + cellSize / 2, baseY - Math.round(6 * s));
        }

        drawRoundedRect(ctx, cx, baseY, cellSize, cellSize, Math.round(9 * s));
        if (cell.variant === 'active') {
          ctx.fillStyle = p.blue;
          ctx.fill();
        } else if (cell.variant === 'stop') {
          ctx.fillStyle = p.bg;
          ctx.fill();
          ctx.strokeStyle = p.red;
          ctx.lineWidth = Math.max(2, 2.2 * s);
          ctx.setLineDash([5 * s, 4 * s]);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = p.surface;
          ctx.fill();
          ctx.strokeStyle = p.line;
          ctx.lineWidth = Math.max(1, 1.2 * s);
          ctx.stroke();
        }

        ctx.fillStyle =
          cell.variant === 'active'
            ? '#ffffff'
            : cell.variant === 'stop'
              ? p.red
              : p.ink;
        ctx.textAlign = 'center';
        ctx.font = `600 ${Math.round(20 * s)}px "JetBrains Mono", monospace`;
        ctx.fillText(cell.value, cx + cellSize / 2, baseY + Math.round(33 * s));

        if (cell.bottomLabel) {
          ctx.fillStyle = cell.bottomAccent === 'red' ? p.red : p.muted;
          ctx.font = `600 ${Math.round(13 * s)}px "JetBrains Mono", monospace`;
          ctx.fillText(
            cell.bottomLabel,
            cx + cellSize / 2,
            baseY + cellSize + Math.round(18 * s)
          );
        }
        ctx.textAlign = 'left';
      });

      cursorY += cellSize + Math.round(42 * s);
    } else if (block.type === 'list') {
      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(17 * s)}px "Golos Text", system-ui, sans-serif`;
      for (const item of block.items) {
        const lines = wrapCanvasText(ctx, `•  ${item}`, contentWidth);
        for (const line of lines) {
          if (cursorY > maxContentY) break;
          ctx.fillText(line, padX, cursorY);
          cursorY += Math.round(25 * s);
        }
        cursorY += Math.round(4 * s);
      }
      cursorY += Math.round(8 * s);
    } else if (block.type === 'vs' || block.type === 'kid') {
      const isVs = block.type === 'vs';
      ctx.font = `400 ${Math.round(16 * s)}px "Golos Text", system-ui, sans-serif`;
      const lines = wrapCanvasText(ctx, block.text, contentWidth - Math.round(32 * s));
      const boxH = Math.round(36 * s) + lines.length * Math.round(23 * s) + Math.round(12 * s);
      const by = cursorY - Math.round(14 * s);

      drawRoundedRect(ctx, padX, by, contentWidth, boxH, Math.round(10 * s));
      ctx.fillStyle = isVs ? p.redSoft : p.greenSoft;
      ctx.fill();
      ctx.strokeStyle = isVs ? p.redLine : p.greenLine;
      ctx.lineWidth = Math.max(1.2, 1.5 * s);
      ctx.stroke();

      ctx.fillStyle = isVs ? p.red : p.green;
      ctx.font = `600 ${Math.round(14 * s)}px "Golos Text", system-ui, sans-serif`;
      ctx.fillText(block.label, padX + Math.round(16 * s), by + Math.round(24 * s));

      ctx.fillStyle = p.ink;
      ctx.font = `400 ${Math.round(16 * s)}px "Golos Text", system-ui, sans-serif`;
      lines.forEach((line, idx) => {
        ctx.fillText(
          line,
          padX + Math.round(16 * s),
          by + Math.round(48 * s) + idx * Math.round(23 * s)
        );
      });

      cursorY += boxH + Math.round(12 * s);
    } else if (block.type === 'tasks') {
      for (const task of block.tasks) {
        if (cursorY > maxContentY - Math.round(40 * s)) break;
        ctx.font = `500 ${Math.round(16.5 * s)}px "Golos Text", system-ui, sans-serif`;
        const lines = wrapCanvasText(
          ctx,
          `${task.number}. ${task.prompt}`,
          contentWidth - Math.round(32 * s)
        );
        const boxH = Math.round(24 * s) + lines.length * Math.round(24 * s);
        const by = cursorY - Math.round(14 * s);
        drawRoundedRect(ctx, padX, by, contentWidth, boxH, Math.round(10 * s));
        ctx.fillStyle = p.surface;
        ctx.fill();
        ctx.strokeStyle = p.line;
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.stroke();

        ctx.fillStyle = p.ink;
        lines.forEach((line, li) => {
          ctx.fillText(
            line,
            padX + Math.round(16 * s),
            by + Math.round(28 * s) + li * Math.round(24 * s)
          );
        });
        cursorY += boxH + Math.round(10 * s);
      }
    }
  }

  // 6. Optional animated Robot Grid on right side of Robot slides
  if (hasRobot) {
    const scenario = getRobotScenario(slide.robotScenarioId);
    if (scenario) {
      const steps = runRobotScenario(scenario);
      const stepIndex = Math.min(
        steps.length - 1,
        Math.floor(slideProgress * steps.length)
      );
      const current = steps[stepIndex];

      const panelX = padX + contentWidth + Math.round(32 * s);
      const panelW = width - panelX - Math.round(56 * s);
      const panelY = topY + Math.round(34 * s);
      const panelH = Math.round(330 * s);

      drawRoundedRect(ctx, panelX, panelY, panelW, panelH, Math.round(14 * s));
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.line;
      ctx.lineWidth = Math.max(1.5, 1.8 * s);
      ctx.stroke();

      ctx.fillStyle = p.muted;
      ctx.font = `600 ${Math.round(14 * s)}px "Golos Text", system-ui, sans-serif`;
      ctx.fillText(
        `Поле Робота · шаг ${stepIndex} из ${steps.length - 1}`,
        panelX + Math.round(18 * s),
        panelY + Math.round(28 * s)
      );

      const gridAreaW = panelW - Math.round(36 * s);
      const gridAreaH = panelH - Math.round(70 * s);
      const cellS = Math.min(
        Math.floor(gridAreaW / scenario.cols),
        Math.floor(gridAreaH / scenario.rows)
      );
      const gx = panelX + Math.round((panelW - cellS * scenario.cols) / 2);
      const gy = panelY + Math.round(44 * s) + Math.round((gridAreaH - cellS * scenario.rows) / 2);

      const filledSet = new Set(current.filled);
      for (let x = 0; x < scenario.cols; x++) {
        for (let y = 0; y < scenario.rows; y++) {
          const isFilled = filledSet.has(`${x},${y}`);
          drawRoundedRect(
            ctx,
            gx + x * cellS + 2,
            gy + y * cellS + 2,
            cellS - 4,
            cellS - 4,
            Math.round(5 * s)
          );
          ctx.fillStyle = isFilled ? p.blue : p.surface;
          ctx.fill();
        }
      }

      // Outer border
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = Math.max(2, 2.5 * s);
      ctx.strokeRect(gx, gy, cellS * scenario.cols, cellS * scenario.rows);

      // Internal walls
      ctx.strokeStyle = p.red;
      ctx.lineWidth = Math.max(4, 5 * s);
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

      // Robot avatar
      const rx = gx + current.x * cellS;
      const ry = gy + current.y * cellS;
      const padR = Math.round(cellS * 0.16);
      drawRoundedRect(
        ctx,
        rx + padR,
        ry + padR,
        cellS - padR * 2,
        cellS - padR * 2,
        Math.round(6 * s)
      );
      ctx.fillStyle = p.ink;
      ctx.fill();

      // Robot visor & eyes
      const visorW = cellS - padR * 2.8;
      const visorH = Math.round((cellS - padR * 2) * 0.4);
      drawRoundedRect(
        ctx,
        rx + (cellS - visorW) / 2,
        ry + padR + Math.round(cellS * 0.1),
        visorW,
        visorH,
        Math.round(3 * s)
      );
      ctx.fillStyle = p.bg;
      ctx.fill();

      ctx.fillStyle = p.blue;
      const eyeY = ry + padR + Math.round(cellS * 0.1) + visorH / 2;
      const eyeR = Math.max(2, cellS * 0.065);
      ctx.beginPath();
      ctx.arc(rx + cellS * 0.38, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(rx + cellS * 0.62, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // 7. Cinema-grade Burned-in Subtitles Bar
  if (burnSubtitles && activeCue && activeCue.text.trim()) {
    ctx.font = `500 ${Math.round(22 * s)}px "Golos Text", system-ui, sans-serif`;
    const maxSubW = width - Math.round(180 * s);
    const subLines = wrapCanvasText(ctx, activeCue.text, maxSubW).slice(0, 2);
    const lineH = Math.round(30 * s);
    const padV = Math.round(14 * s);
    const padH = Math.round(24 * s);
    const longestW = Math.max(...subLines.map((l) => ctx.measureText(l).width));
    const boxW = Math.min(maxSubW + padH * 2, longestW + padH * 2);
    const boxH = subLines.length * lineH + padV * 2;
    const bx = Math.round((width - boxW) / 2);
    const by = height - boxH - Math.round(28 * s);

    drawRoundedRect(ctx, bx, by, boxW, boxH, Math.round(12 * s));
    ctx.fillStyle = p.subBg;
    ctx.fill();

    ctx.fillStyle = p.subText;
    ctx.textAlign = 'center';
    subLines.forEach((line, idx) => {
      ctx.fillText(
        line,
        width / 2,
        by + padV + Math.round(22 * s) + idx * lineH
      );
    });
    ctx.textAlign = 'left';
  }
}
