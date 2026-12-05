import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { runRobotScenario } from '../utils/robotEngine';
import type { RobotScenario } from '../types/course';

interface RobotSimulatorProps {
  scenario: RobotScenario;
  compact?: boolean;
  showCode?: boolean;
  autoPlayPreview?: boolean;
}

export function RobotSimulator({
  scenario,
  compact = false,
  showCode = true,
  autoPlayPreview = false,
}: RobotSimulatorProps) {
  const steps = useMemo(() => runRobotScenario(scenario), [scenario]);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(autoPlayPreview);
  const [speedMs, setSpeedMs] = useState(380);

  // Reset step index whenever the selected scenario changes
  useEffect(() => {
    setStepIdx(0);
    setPlaying(autoPlayPreview);
  }, [scenario.id, autoPlayPreview]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= steps.length - 1) {
          if (autoPlayPreview) {
            return 0;
          }
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [playing, steps.length, speedMs, autoPlayPreview]);

  const current = steps[Math.min(stepIdx, steps.length - 1)] ?? steps[0];
  const filledSet = useMemo(() => new Set(current.filled), [current.filled]);
  const cellSize = 40;
  const svgW = scenario.cols * cellSize;
  const svgH = scenario.rows * cellSize;

  const handleTogglePlay = () => {
    if (stepIdx >= steps.length - 1) {
      setStepIdx(0);
      setPlaying(true);
    } else {
      setPlaying((prev) => !prev);
    }
  };

  const handleStep = () => {
    setPlaying(false);
    setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
  };

  const handleReset = () => {
    setPlaying(false);
    setStepIdx(0);
  };

  return (
    <div className="rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--nb-ink)]">
            {scenario.title}
          </div>
          <div className="text-xs text-[var(--nb-muted)] tabular-nums">
            Шаг {stepIdx} из {steps.length - 1} · Закрашено {current.filled.length} · {current.action}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? 'Пауза Робота' : 'Запустить Робота'}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--nb-btn-bg)] px-3 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? 'Пауза' : 'Запустить'}</span>
          </button>
          <button
            type="button"
            onClick={handleStep}
            disabled={stepIdx >= steps.length - 1}
            aria-label="Один шаг Робота"
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] disabled:opacity-40 whitespace-nowrap"
          >
            <StepForward className="h-3.5 w-3.5" />
            {!compact && <span>Шаг</span>}
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Сбросить Робота"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {!compact && (
            <button
              type="button"
              onClick={() => setSpeedMs((ms) => (ms === 380 ? 170 : 380))}
              aria-label="Переключить скорость Робота"
              className="inline-flex h-9 items-center rounded-lg border border-[var(--nb-line)] bg-[var(--nb-surface)] px-2.5 text-xs font-medium text-[var(--nb-muted)] tabular-nums hover:text-[var(--nb-ink)] whitespace-nowrap"
            >
              {speedMs === 380 ? '1×' : '2×'}
            </button>
          )}
        </div>
      </div>

      <div className={showCode && !compact ? 'grid gap-4 lg:grid-cols-[1.2fr_1fr] lg:items-start' : ''}>
        <div className="rounded-lg border border-[var(--nb-line)] bg-[var(--nb-surface)] p-2.5">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            role="img"
            aria-label={`Поле Робота: ${scenario.title}, позиция (${current.x}, ${current.y})`}
            className="block h-auto w-full"
          >
            {Array.from({ length: scenario.cols }).map((_, x) =>
              Array.from({ length: scenario.rows }).map((__, y) => {
                const isFilled = filledSet.has(`${x},${y}`);
                return (
                  <rect
                    key={`${x}-${y}`}
                    x={x * cellSize + 1.5}
                    y={y * cellSize + 1.5}
                    width={cellSize - 3}
                    height={cellSize - 3}
                    rx={4}
                    fill={isFilled ? 'var(--nb-blue)' : 'var(--nb-bg)'}
                    stroke="var(--nb-line)"
                    strokeWidth={1}
                  />
                );
              })
            )}

            {/* Internal walls */}
            {scenario.walls.map((w, idx) =>
              w.side === 'right' ? (
                <line
                  key={idx}
                  x1={(w.x + 1) * cellSize}
                  y1={w.y * cellSize}
                  x2={(w.x + 1) * cellSize}
                  y2={(w.y + 1) * cellSize}
                  stroke="var(--nb-red)"
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              ) : (
                <line
                  key={idx}
                  x1={w.x * cellSize}
                  y1={(w.y + 1) * cellSize}
                  x2={(w.x + 1) * cellSize}
                  y2={(w.y + 1) * cellSize}
                  stroke="var(--nb-red)"
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              )
            )}

            {/* Outer boundary */}
            <rect
              x={1}
              y={1}
              width={svgW - 2}
              height={svgH - 2}
              fill="none"
              stroke="var(--nb-ink)"
              strokeWidth={2.5}
              rx={3}
            />

            {/* Robot marker */}
            <g transform={`translate(${current.x * cellSize} ${current.y * cellSize})`}>
              <rect x={7} y={8} width={26} height={26} rx={6} fill="var(--nb-ink)" />
              <rect x={10} y={11} width={20} height={10} rx={3} fill="var(--nb-bg)" />
              <circle cx={15.5} cy={16} r={2.6} fill="var(--nb-blue)" />
              <circle cx={24.5} cy={16} r={2.6} fill="var(--nb-blue)" />
              <line x1={20} y1={8} x2={20} y2={3} stroke="var(--nb-ink)" strokeWidth={2} />
              <circle cx={20} cy={3} r={2.4} fill="var(--nb-red)" />
            </g>
          </svg>
        </div>

        {showCode && scenario.codeLines.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-[var(--nb-line)] bg-[var(--nb-code)] p-3 font-mono text-xs leading-relaxed">
            {scenario.codeLines.map((line, i) => {
              const lineNum = i + 1;
              const isHighlighted = current.line === lineNum;
              return (
                <div
                  key={i}
                  className={`flex gap-3 rounded px-1.5 py-0.5 ${
                    isHighlighted
                      ? 'bg-[var(--nb-blue-soft)] text-[var(--nb-blue)] font-semibold'
                      : 'text-[var(--nb-ink)]'
                  }`}
                >
                  <span className="w-4 shrink-0 select-none text-right text-[var(--nb-muted)] tabular-nums">
                    {lineNum}
                  </span>
                  <span className="whitespace-pre">{line || ' '}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
