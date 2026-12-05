import { useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';

export type AppView = 'overview' | 'player' | 'studio' | 'subtitles' | 'robot';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'overview', label: 'Обзор' },
  { id: 'player', label: 'Слайды' },
  { id: 'subtitles', label: 'Субтитры' },
  { id: 'robot', label: 'Робот' },
];

export function Header({ activeView, onNavigate }: HeaderProps): ReactNode {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--nb-line)] bg-[var(--nb-bg)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="shrink-0 whitespace-nowrap font-['Unbounded',sans-serif] text-base font-semibold tracking-tight text-[var(--nb-ink)] transition-colors hover:text-[var(--nb-blue)] sm:text-lg"
        >
          Курс Python · 1
        </button>

        {/* Zone 2: Clean single-line navigation links (desktop) */}
        <nav
          aria-label="Основная навигация"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative shrink-0 whitespace-nowrap py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'text-[var(--nb-blue)]'
                    : 'text-[var(--nb-muted)] hover:text-[var(--nb-ink)]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--nb-blue)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action + mobile menu button */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelect('studio')}
            className={`shrink-0 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeView === 'studio'
                ? 'bg-[var(--nb-ink)] text-[var(--nb-bg)]'
                : 'bg-[var(--nb-btn-bg)] text-white hover:opacity-90'
            }`}
          >
            Видеостудия
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Закрыть меню разделов' : 'Открыть меню разделов'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)] md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileMenuOpen && (
        <nav
          aria-label="Мобильная навигация"
          className="border-t border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 py-2 md:hidden"
        >
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`h-11 rounded-lg px-3 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'text-[var(--nb-ink)] hover:bg-[var(--nb-surface)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
