import { AlertTriangle, ChevronDown, Lightbulb } from 'lucide-react';
import { getRobotScenario } from '../data/robotScenarios';
import { RobotSimulator } from './RobotSimulator';
import type { CourseSlide } from '../types/course';

interface SlideContentProps {
  slide: CourseSlide;
  showInlineRobot?: boolean;
}

function renderCodeWithComments(code: string) {
  return code.split('\n').map((line, idx) => {
    const hashPos = line.indexOf('#');
    const slashPos = line.indexOf('//');
    const commentIdx =
      hashPos >= 0 && slashPos >= 0
        ? Math.min(hashPos, slashPos)
        : hashPos >= 0
          ? hashPos
          : slashPos;

    if (commentIdx >= 0) {
      return (
        <span key={idx} className="block">
          <span>{line.slice(0, commentIdx)}</span>
          <span className="text-[var(--nb-muted)]">{line.slice(commentIdx)}</span>
        </span>
      );
    }
    return (
      <span key={idx} className="block">
        {line || ' '}
      </span>
    );
  });
}

export function SlideContent({
  slide,
  showInlineRobot = true,
}: SlideContentProps) {
  const robotScenario = showInlineRobot
    ? getRobotScenario(slide.robotScenarioId)
    : undefined;

  return (
    <article className="space-y-4">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--nb-red)] tabular-nums">
          {slide.topicNumber === 0 ? (
            <span>Вступление</span>
          ) : slide.topicNumber === 11 ? (
            <span>Заключение</span>
          ) : (
            <>
              <span>Раздел {slide.topicNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{slide.topicTitle}</span>
              <span aria-hidden="true">·</span>
              <span>
                Слайд {slide.slideIndexInTopic} из {slide.totalSlidesInTopic}
              </span>
            </>
          )}
        </div>

        <h2 className="text-xl font-semibold leading-tight text-[var(--nb-ink)] sm:text-2xl">
          {slide.title}
        </h2>

        {slide.subtitle && (
          <p className="text-sm text-[var(--nb-muted)]">{slide.subtitle}</p>
        )}
      </header>

      <div className="space-y-3.5 text-[15px] leading-relaxed text-[var(--nb-ink)]">
        {slide.blocks.map((block, index) => {
          switch (block.type) {
            case 'paragraph':
              return (
                <p key={index} className="max-w-[70ch]">
                  {block.text}
                </p>
              );

            case 'subheading':
              return (
                <h3
                  key={index}
                  className="pt-1 text-base font-semibold text-[var(--nb-ink)]"
                >
                  {block.text}
                </h3>
              );

            case 'code':
              return (
                <pre
                  key={index}
                  className="overflow-x-auto rounded-xl border border-[var(--nb-line)] bg-[var(--nb-code)] p-4 text-[13.5px] leading-relaxed text-[var(--nb-ink)]"
                >
                  <code>{renderCodeWithComments(block.code)}</code>
                </pre>
              );

            case 'list':
              return (
                <ul
                  key={index}
                  className="list-disc space-y-1.5 pl-5 text-[15px]"
                >
                  {block.items.map((item, li) => (
                    <li key={li}>{item}</li>
                  ))}
                </ul>
              );

            case 'comparison':
              return (
                <div
                  key={index}
                  className={`grid gap-2.5 ${
                    block.items.length === 3
                      ? 'sm:grid-cols-3'
                      : 'sm:grid-cols-2'
                  }`}
                >
                  {block.items.map((item, ci) => (
                    <div
                      key={ci}
                      className="rounded-xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-3"
                    >
                      <div
                        className={`mb-1.5 text-xs font-semibold ${
                          item.label === 'Python'
                            ? 'text-[var(--nb-blue)]'
                            : 'text-[var(--nb-muted)]'
                        }`}
                      >
                        {item.label}
                      </div>
                      <pre className="overflow-x-auto text-[13px] leading-relaxed text-[var(--nb-ink)]">
                        <code>{renderCodeWithComments(item.code)}</code>
                      </pre>
                    </div>
                  ))}
                </div>
              );

            case 'rows':
              return (
                <div
                  key={index}
                  className="divide-y divide-[var(--nb-line)] border-y border-[var(--nb-line)]"
                >
                  {block.rows.map((row, ri) => (
                    <div
                      key={ri}
                      className="grid gap-1.5 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4"
                    >
                      <code className="text-[13.5px] font-semibold text-[var(--nb-blue)]">
                        {row.term}
                      </code>
                      <div>
                        <div className="text-sm text-[var(--nb-ink)]">
                          {row.desc}
                        </div>
                        {row.note && (
                          <div className="text-xs text-[var(--nb-muted)]">
                            {row.note}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );

            case 'cells':
              return (
                <div key={index} className="flex flex-wrap gap-2 py-1">
                  {block.cells.map((cell, ci) => (
                    <div
                      key={ci}
                      className="flex flex-col items-center gap-1 font-mono text-xs text-[var(--nb-muted)]"
                    >
                      {cell.topLabel && (
                        <span className="tabular-nums">{cell.topLabel}</span>
                      )}
                      <div
                        className={`grid h-12 w-12 place-items-center rounded-lg text-base font-semibold tabular-nums ${
                          cell.variant === 'active'
                            ? 'bg-[var(--nb-blue)] text-white'
                            : cell.variant === 'stop'
                              ? 'border-2 border-dashed border-[var(--nb-red)] bg-[var(--nb-bg)] text-[var(--nb-red)]'
                              : 'border border-[var(--nb-line)] bg-[var(--nb-surface)] text-[var(--nb-ink)]'
                        }`}
                      >
                        {cell.value}
                      </div>
                      {cell.bottomLabel && (
                        <span
                          className={`tabular-nums ${
                            cell.bottomAccent === 'red'
                              ? 'font-semibold text-[var(--nb-red)]'
                              : 'text-[var(--nb-muted)]'
                          }`}
                        >
                          {cell.bottomLabel}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              );

            case 'vs':
              return (
                <div
                  key={index}
                  className="rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] p-3.5"
                >
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--nb-red)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{block.label}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--nb-ink)]">
                    {block.text}
                  </p>
                </div>
              );

            case 'kid':
              return (
                <div
                  key={index}
                  className="rounded-xl border border-dashed border-[var(--nb-green-line)] bg-[var(--nb-green-soft)] p-3.5"
                >
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--nb-green)]">
                    <Lightbulb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{block.label}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[var(--nb-ink)]">
                    {block.text}
                  </p>
                </div>
              );

            case 'tasks':
              return (
                <div key={index} className="space-y-3">
                  {block.tasks.map((task) => (
                    <div
                      key={task.number}
                      className="rounded-xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-3.5"
                    >
                      <p className="mb-2 text-sm font-medium text-[var(--nb-ink)]">
                        <span className="font-semibold text-[var(--nb-blue)] tabular-nums">
                          {task.number}.
                        </span>{' '}
                        {task.prompt}
                      </p>
                      <details className="group rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 py-2">
                        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[var(--nb-blue)]">
                          <span>Показать решение задачи {task.number}</span>
                          <ChevronDown
                            className="h-4 w-4 transition-transform group-open:rotate-180"
                            aria-hidden="true"
                          />
                        </summary>
                        <pre className="mt-2.5 overflow-x-auto rounded-lg bg-[var(--nb-code)] p-3 text-xs leading-relaxed text-[var(--nb-ink)]">
                          <code>{renderCodeWithComments(task.solution)}</code>
                        </pre>
                      </details>
                    </div>
                  ))}
                </div>
              );
          }
        })}
      </div>

      {robotScenario && (
        <div className="pt-2">
          <RobotSimulator scenario={robotScenario} compact showCode={false} />
        </div>
      )}
    </article>
  );
}
