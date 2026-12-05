import { useMemo, useState } from 'react';
import { Download, Play, Search } from 'lucide-react';
import { COURSE_SLIDES } from '../data/courseData';
import { formatTimecode } from '../utils/srt';
import type { SlideSegment } from '../types/course';

interface SubtitlesViewProps {
  segments: SlideSegment[];
  onJumpToMoment: (timeSec: number) => void;
}

export function SubtitlesView({
  segments,
  onJumpToMoment,
}: SubtitlesViewProps) {
  const [query, setQuery] = useState('');

  const filteredSegments = useMemo(() => {
    const cleaned = query.trim().toLowerCase();
    return segments
      .map((seg, idx) => {
        const slide = COURSE_SLIDES[idx];
        const matchingCues = cleaned
          ? seg.cues.filter(
              (c) =>
                c.text.toLowerCase().includes(cleaned) ||
                slide?.title.toLowerCase().includes(cleaned)
            )
          : seg.cues;
        return { seg, slide, matchingCues };
      })
      .filter((item) => item.slide && item.matchingCues.length > 0);
  }, [segments, query]);

  const totalMatchingCues = filteredSegments.reduce(
    (sum, item) => sum + item.matchingCues.length,
    0
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--nb-line)] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--nb-ink)] sm:text-3xl">
            Субтитры и таймкоды курса
          </h1>
          <p className="mt-1.5 text-sm text-[var(--nb-muted)]">
            Все 240 реплик из файла SRT, сгруппированные по 48 слайдам. Нажмите
            на любую строку, чтобы перейти к точному моменту презентации.
          </p>
        </div>

        <a
          href="/assets/aistudio/Python_kurs_subtitry_9b6dba23.srt"
          download="Python_kurs_subtitry.srt"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 text-xs font-semibold text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] whitespace-nowrap"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Скачать исходный .srt</span>
        </a>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nb-muted)]"
            aria-hidden="true"
          />
          <label htmlFor="all-subtitles-search" className="sr-only">
            Поиск по всем субтитрам курса
          </label>
          <input
            id="all-subtitles-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Найти термин: IndentationError, кортеж, PHP, Робот…"
            className="h-11 w-full rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] pl-10 pr-4 text-sm text-[var(--nb-ink)] placeholder:text-[var(--nb-muted)]"
          />
        </div>

        <span className="text-xs text-[var(--nb-muted)] tabular-nums">
          Найдено реплик: {totalMatchingCues} · слайдов: {filteredSegments.length}
        </span>
      </div>

      {filteredSegments.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] py-14 text-center text-sm text-[var(--nb-muted)]">
          По запросу «{query}» ничего не найдено. Попробуйте другой термин.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSegments.map(({ seg, slide, matchingCues }) => (
            <section
              key={slide.id}
              className="rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--nb-red)] tabular-nums">
                    {slide.topicNumber === 0
                      ? 'Вступление'
                      : slide.topicNumber === 11
                        ? 'Заключение'
                        : `Раздел ${slide.topicNumber} · ${slide.topicTitle} · ${slide.topicNumber}.${slide.slideIndexInTopic}`}
                  </div>
                  <h2 className="mt-0.5 font-['Golos_Text',sans-serif] text-base font-semibold text-[var(--nb-ink)]">
                    {slide.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToMoment(seg.startSec + 0.05)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs font-medium text-[var(--nb-blue)] transition-colors hover:border-[var(--nb-blue)] tabular-nums whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Открыть с {formatTimecode(seg.startSec)}</span>
                </button>
              </div>

              <div className="divide-y divide-[var(--nb-line)] rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)]">
                {matchingCues.map((cue) => (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => onJumpToMoment(cue.startSec + 0.05)}
                    className="flex w-full items-baseline gap-3 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-[var(--nb-surface)]"
                  >
                    <span className="shrink-0 font-mono text-xs text-[var(--nb-muted)] tabular-nums">
                      {formatTimecode(cue.startSec)}
                    </span>
                    <span className="text-[var(--nb-ink)]">{cue.text}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
