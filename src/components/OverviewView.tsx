import { Check, Film, Moon, Play, Sun } from 'lucide-react';
import { COURSE_SLIDES, COURSE_TOPICS } from '../data/courseData';
import { ROBOT_SCENARIOS } from '../data/robotScenarios';
import { formatTimecode } from '../utils/srt';
import { RobotSimulator } from './RobotSimulator';
import type { SlideSegment } from '../types/course';

interface OverviewViewProps {
  segments: SlideSegment[];
  completedTopics: Record<string, boolean>;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onStartPlayback: (slideIndex?: number) => void;
  onOpenTopic: (topicId: string) => void;
  onOpenStudio: () => void;
}

const GROUPS: Array<'Основы' | 'Повторение и данные' | 'Свои команды' | 'Практика'> = [
  'Основы',
  'Повторение и данные',
  'Свои команды',
  'Практика',
];

function pluralizeSlides(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} слайд`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} слайда`;
  }
  return `${count} слайдов`;
}

export function OverviewView({
  segments,
  completedTopics,
  theme,
  onToggleTheme,
  onStartPlayback,
  onOpenTopic,
  onOpenStudio,
}: OverviewViewProps) {
  const completedCount = COURSE_TOPICS.filter((t) => completedTopics[t.id]).length;
  const progressPct = Math.round((completedCount / COURSE_TOPICS.length) * 100);
  const totalDurationSec =
    segments.length > 0 ? segments[segments.length - 1].endSec : 892;

  const getTopicStartTime = (firstSlideId: string): number => {
    const slide = COURSE_SLIDES.find((s) => s.id === firstSlideId);
    if (!slide) return 0;
    return segments[slide.segmentIndex]?.startSec ?? 0;
  };

  return (
    <div>
      {/* Squared-notebook Hero */}
      <section className="notebook-paper border-b-2 border-[var(--nb-red)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:py-14">
          <div className="space-y-5">
            <div className="inline-flex flex-wrap items-center gap-2 bg-[var(--nb-bg)] px-1 text-xs font-medium text-[var(--nb-muted)] tabular-nums">
              <span>10 разделов</span>
              <span aria-hidden="true">·</span>
              <span>46 слайдов</span>
              <span aria-hidden="true">·</span>
              <span>240 реплик субтитров</span>
              <span aria-hidden="true">·</span>
              <span>{formatTimecode(totalDurationSec)}</span>
            </div>

            <h1 className="max-w-xl bg-[var(--nb-bg)]/90 text-3xl font-semibold leading-[1.12] text-[var(--nb-ink)] sm:text-5xl">
              Курс Python, уровень 1
            </h1>

            <p className="max-w-[56ch] bg-[var(--nb-bg)]/95 text-base leading-relaxed text-[var(--nb-ink)]">
              От первой команды <code>print</code> до функций и задач с Роботом.
              Слайды автоматически синхронизированы с таймкодами субтитров,
              живой человеческой озвучкой и генерацией готового HD-видео.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onStartPlayback(0)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--nb-btn-bg)] px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Смотреть по субтитрам</span>
              </button>

              <button
                type="button"
                onClick={onOpenStudio}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-5 text-sm font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] whitespace-nowrap"
              >
                <Film className="h-4 w-4" aria-hidden="true" />
                <span>Сгенерировать видео</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark'
                    ? 'Включить светлую тему тетради'
                    : 'Включить тёмную тему тетради'
                }
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3.5 text-sm font-medium text-[var(--nb-muted)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-ink)] whitespace-nowrap"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4" aria-hidden="true" />
                    <span>Светлая</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4" aria-hidden="true" />
                    <span>Тёмная</span>
                  </>
                )}
              </button>
            </div>

            {/* Course progress bar */}
            <div className="inline-flex items-center gap-3 rounded-lg bg-[var(--nb-bg)]/95 py-1.5 pr-3 text-sm">
              <div
                className="h-2 w-40 overflow-hidden rounded-full bg-[var(--nb-grid)]"
                role="progressbar"
                aria-valuenow={completedCount}
                aria-valuemin={0}
                aria-valuemax={COURSE_TOPICS.length}
                aria-label="Прогресс прохождения разделов"
              >
                <div
                  className="h-full bg-[var(--nb-green)] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="text-xs font-medium text-[var(--nb-muted)] tabular-nums">
                Пройдено {completedCount} из {COURSE_TOPICS.length} разделов
              </span>
            </div>
          </div>

          <div>
            <RobotSimulator
              scenario={ROBOT_SCENARIOS[0]}
              compact
              showCode={false}
            />
          </div>
        </div>
      </section>

      {/* 10 Topics Table of Contents */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="space-y-8">
          {GROUPS.map((group) => {
            const topicsInGroup = COURSE_TOPICS.filter((t) => t.group === group);
            return (
              <div key={group}>
                <h2 className="mb-3.5 font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-muted)]">
                  {group}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {topicsInGroup.map((topic) => {
                    const isDone = Boolean(completedTopics[topic.id]);
                    const startSec = getTopicStartTime(topic.slideIds[0]);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onOpenTopic(topic.id)}
                        className="group grid grid-cols-[44px_1fr_20px] items-center gap-3.5 rounded-xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-4 text-left transition-colors hover:border-[var(--nb-blue)] hover:bg-[var(--nb-bg)]"
                      >
                        <span
                          className={`grid h-11 w-11 place-items-center rounded-full border-2 font-['Unbounded',sans-serif] text-base font-semibold tabular-nums transition-colors ${
                            isDone
                              ? 'border-[var(--nb-red)] bg-[var(--nb-red)] text-white'
                              : 'border-[var(--nb-red)] text-[var(--nb-red)]'
                          }`}
                        >
                          {topic.number}
                        </span>

                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-semibold text-[var(--nb-ink)] group-hover:text-[var(--nb-blue)]">
                            {topic.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-[var(--nb-muted)]">
                            {topic.desc}
                          </span>
                          <span className="mt-1 block text-xs text-[var(--nb-muted)] tabular-nums">
                            {pluralizeSlides(topic.slideIds.length)} · с {formatTimecode(startSec)}
                          </span>
                        </span>

                        <span className="flex justify-end">
                          {isDone && (
                            <Check
                              className="h-5 w-5 text-[var(--nb-green)]"
                              aria-label="Раздел пройден"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
