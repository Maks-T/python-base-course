import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { COURSE_SLIDES } from '../data/courseData';
import { ROBOT_SCENARIOS } from '../data/robotScenarios';
import { RobotSimulator } from './RobotSimulator';

interface RobotLabViewProps {
  onOpenSlideById: (slideId: string) => void;
}

const SLIDE_REF_TO_ID: Record<string, string> = {
  Обзор: 'intro',
  '4.4': 'cond-4',
  '5.6': 'loops-6',
  '8.4': 'func-4',
  '10.2': 'practice-2',
  '10.4': 'practice-4',
};

export function RobotLabView({ onOpenSlideById }: RobotLabViewProps) {
  const [selectedId, setSelectedId] = useState(ROBOT_SCENARIOS[0].id);
  const scenario =
    ROBOT_SCENARIOS.find((s) => s.id === selectedId) ?? ROBOT_SCENARIOS[0];
  const linkedSlideId = SLIDE_REF_TO_ID[scenario.slideRef];
  const linkedSlide = COURSE_SLIDES.find((s) => s.id === linkedSlideId);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--nb-line)] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--nb-ink)] sm:text-3xl">
            Песочница Робота (pyrob)
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--nb-muted)]">
            Все примеры и практические задачи с Роботом из курса «Python,
            уровень 1». Наблюдайте пошаговое выполнение условий, циклов и
            функций прямо на клетчатом поле.
          </p>
        </div>

        {linkedSlide && (
          <button
            type="button"
            onClick={() => onOpenSlideById(linkedSlide.id)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 text-xs font-semibold text-[var(--nb-blue)] transition-colors hover:border-[var(--nb-blue)] whitespace-nowrap"
          >
            <span>Открыть слайд {scenario.slideRef}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-1.5 rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-3">
          <div className="px-2 pb-1 text-xs font-semibold text-[var(--nb-muted)]">
            Программы из курса ({ROBOT_SCENARIOS.length})
          </div>
          {ROBOT_SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                    : 'text-[var(--nb-ink)] hover:bg-[var(--nb-bg)]'
                }`}
              >
                <div className="text-xs font-semibold">{item.title}</div>
                <div className="mt-0.5 text-[11px] text-[var(--nb-muted)]">
                  Слайд {item.slideRef}
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          <p className="text-sm text-[var(--nb-muted)]">
            {scenario.description}
          </p>
          <RobotSimulator scenario={scenario} showCode />
        </div>
      </div>
    </div>
  );
}
