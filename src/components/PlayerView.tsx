import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  FileAudio,
  Film,
  Loader2,
  Moon,
  Pause,
  Play,
  Search,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { COURSE_SLIDES, COURSE_TOPICS } from '../data/courseData';
import { VOICE_OPTIONS } from '../data/voiceOptions';
import { formatTimecode, searchSubtitles } from '../utils/srt';
import { SlideContent } from './SlideContent';
import type {
  CustomAudioTrack,
  SlideSegment,
  SubtitleCue,
  VoiceName,
} from '../types/course';

interface PlayerViewProps {
  cues: SubtitleCue[];
  segments: SlideSegment[];
  currentTimeSec: number;
  totalDurationSec: number;
  activeSlideIndex: number;
  activeCue: SubtitleCue | null;
  isPlaying: boolean;
  playbackRate: number;
  showCaptions: boolean;
  humanVoiceEnabled: boolean;
  voiceLoading: boolean;
  voiceError: string | null;
  voiceName: VoiceName;
  customAudio: CustomAudioTrack | null;
  customAudioLoading: boolean;
  customAudioError: string | null;
  theme: 'light' | 'dark';
  completedTopics: Record<string, boolean>;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onSelectSlide: (slideIndex: number) => void;
  onSetPlaybackRate: (rate: number) => void;
  onToggleCaptions: () => void;
  onToggleHumanVoice: () => void;
  onChangeVoiceName: (name: VoiceName) => void;
  onUploadCustomAudio: (file: File) => void;
  onClearCustomAudio: () => void;
  onRestoreBuiltInAudio?: () => void;
  onToggleTheme: () => void;
  onOpenStudioForCurrent: () => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function PlayerView({
  cues,
  segments,
  currentTimeSec,
  totalDurationSec,
  activeSlideIndex,
  activeCue,
  isPlaying,
  playbackRate,
  showCaptions,
  humanVoiceEnabled,
  voiceLoading,
  voiceError,
  voiceName,
  customAudio,
  customAudioLoading,
  customAudioError,
  theme,
  completedTopics,
  onTogglePlay,
  onSeek,
  onSelectSlide,
  onSetPlaybackRate,
  onToggleCaptions,
  onToggleHumanVoice,
  onChangeVoiceName,
  onUploadCustomAudio,
  onClearCustomAudio,
  onRestoreBuiltInAudio,
  onToggleTheme,
  onOpenStudioForCurrent,
}: PlayerViewProps) {
  const [sideTab, setSideTab] = useState<'subtitles' | 'outline'>('subtitles');
  const [searchQuery, setSearchQuery] = useState('');
  const activeCueBtnRef = useRef<HTMLButtonElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  const activeSlide = COURSE_SLIDES[activeSlideIndex] ?? COURSE_SLIDES[0];

  const filteredCues = useMemo(
    () => searchSubtitles(cues, searchQuery),
    [cues, searchQuery]
  );

  // Keep active subtitle cue in view during playback when not searching
  useEffect(() => {
    if (sideTab !== 'subtitles' || searchQuery.trim()) return;
    if (activeCueBtnRef.current) {
      activeCueBtnRef.current.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [activeCue?.id, sideTab, searchQuery]);

  const topicMarkers = useMemo(() => {
    return COURSE_TOPICS.map((topic) => {
      const firstSlide = COURSE_SLIDES.find((s) => s.id === topic.slideIds[0]);
      const startSec = firstSlide
        ? (segments[firstSlide.segmentIndex]?.startSec ?? 0)
        : 0;
      const pct = totalDurationSec > 0 ? (startSec / totalDurationSec) * 100 : 0;
      return { topic, startSec, pct };
    });
  }, [segments, totalDurationSec]);

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    onSetPlaybackRate(next);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Workspace utility toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--nb-line)] pb-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--nb-muted)] tabular-nums">
          <span className="font-semibold text-[var(--nb-ink)]">
            Слайд {activeSlideIndex + 1} из {COURSE_SLIDES.length}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {formatTimecode(currentTimeSec)} / {formatTimecode(totalDurationSec)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {customAudio?.isBuiltIn
              ? 'Синхронизация с озвучкой'
              : 'Синхронизация по SRT'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleHumanVoice}
            aria-pressed={humanVoiceEnabled}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              humanVoiceEnabled
                ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)] hover:border-[var(--nb-blue)]'
            }`}
          >
            {voiceLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : humanVoiceEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {humanVoiceEnabled ? 'Живой голос: вкл' : 'Озвучить голосом'}
            </span>
          </button>

          {humanVoiceEnabled && (
            <label className="inline-flex items-center">
              <span className="sr-only">Выбор голоса диктора</span>
              <select
                value={voiceName}
                onChange={(e) => onChangeVoiceName(e.target.value as VoiceName)}
                className="h-9 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)]"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
            className="hidden"
            data-testid="player-audio-file-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadCustomAudio(file);
              e.target.value = '';
            }}
          />

          {customAudio ? (
            <div
              data-testid="player-loaded-audio-badge"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-green)] bg-[var(--nb-green-soft)] pl-2.5 pr-1.5 text-xs font-medium text-[var(--nb-green)]"
            >
              <FileAudio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-[190px] truncate" title={customAudio.fileName}>
                {customAudio.fileName}
              </span>
              <span className="font-mono text-[11px] opacity-80 tabular-nums">
                {formatTimecode(customAudio.durationSec)}
              </span>
              <button
                type="button"
                onClick={onClearCustomAudio}
                aria-label="Удалить загруженное аудио"
                className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--nb-bg)]/50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              {onRestoreBuiltInAudio && (
                <button
                  type="button"
                  disabled={customAudioLoading}
                  onClick={onRestoreBuiltInAudio}
                  data-testid="player-restore-builtin-audio-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-green)] bg-[var(--nb-green-soft)] px-2.5 text-xs font-medium text-[var(--nb-green)] transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                >
                  {customAudioLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {customAudioLoading ? 'Загрузка озвучки…' : 'Встроенная озвучка'}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={customAudioLoading}
                onClick={() => audioInputRef.current?.click()}
                data-testid="player-upload-audio-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Загрузить аудио</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenStudioForCurrent}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Экспорт в видео</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-muted)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-ink)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {(voiceError || customAudioError) && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] px-4 py-3 text-sm text-[var(--nb-red)]"
        >
          {customAudioError || voiceError}
        </div>
      )}

      {/* Two-zone Educational Stage + Subtitles/Outline Panel */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(310px,1fr)] lg:items-start">
        {/* Left Zone: Slide Stage + Live Subtitles + Timeline Transport */}
        <div className="space-y-4">
          <div className="notebook-paper rounded-2xl border border-[var(--nb-line)] p-5 sm:p-8">
            <div className="rounded-xl bg-[var(--nb-bg)]/96 p-5 shadow-xs sm:p-7">
              <SlideContent slide={activeSlide} />
            </div>

            {/* Live SRT Subtitle Caption Strip */}
            {showCaptions && (
              <div
                aria-live="polite"
                className="mt-4 flex min-h-[68px] flex-col items-center justify-center rounded-xl bg-[#0f1626] px-5 py-3 text-center text-[#f8fafc]"
              >
                <p className="max-w-2xl text-sm font-medium leading-snug sm:text-base">
                  {activeCue
                    ? activeCue.text
                    : segments[activeSlideIndex]?.cues[0]?.text ||
                      'Пауза между репликами…'}
                </p>
                {activeCue && (
                  <span className="mt-1 font-mono text-[11px] text-[#9aa8c7] tabular-nums">
                    {formatTimecode(activeCue.startSec)} –{' '}
                    {formatTimecode(activeCue.endSec)} · реплика #{activeCue.id}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Synchronized Timeline & Transport Controls */}
          <div className="rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-4">
            {/* Scrubber with 10 topic tick marks */}
            <div className="mb-3">
              <div className="relative flex items-center">
                <label htmlFor="course-timeline-slider" className="sr-only">
                  Шкала времени курса по субтитрам
                </label>
                <input
                  id="course-timeline-slider"
                  type="range"
                  min={0}
                  max={Math.max(1, totalDurationSec)}
                  step={0.1}
                  value={Math.min(currentTimeSec, totalDurationSec)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-[var(--nb-blue)]"
                />
              </div>

              {/* Section markers underneath slider */}
              <div className="relative mt-2 hidden h-4 sm:block" aria-hidden="true">
                {topicMarkers.map(({ topic, pct }) => (
                  <button
                    key={topic.id}
                    type="button"
                    tabIndex={-1}
                    title={`Раздел ${topic.number}: ${topic.title}`}
                    onClick={() => {
                      const idx = COURSE_SLIDES.findIndex(
                        (s) => s.id === topic.slideIds[0]
                      );
                      if (idx >= 0) onSelectSlide(idx);
                    }}
                    style={{ left: `${pct}%` }}
                    className="absolute -translate-x-1/2 font-mono text-[10px] font-medium text-[var(--nb-muted)] hover:text-[var(--nb-blue)] tabular-nums"
                  >
                    {topic.number}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSlide(Math.max(0, activeSlideIndex - 1))}
                  disabled={activeSlideIndex === 0}
                  aria-label="Предыдущий слайд"
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-sm font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] disabled:opacity-35 whitespace-nowrap"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Назад</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Пауза' : 'Воспроизвести'}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--nb-btn-bg)] px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span>Пауза</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Воспроизвести</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onSelectSlide(
                      Math.min(COURSE_SLIDES.length - 1, activeSlideIndex + 1)
                    )
                  }
                  disabled={activeSlideIndex >= COURSE_SLIDES.length - 1}
                  aria-label="Следующий слайд"
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-sm font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] disabled:opacity-35 whitespace-nowrap"
                >
                  <span className="hidden sm:inline">Дальше</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-[var(--nb-muted)] tabular-nums">
                  {formatTimecode(currentTimeSec)} /{' '}
                  {formatTimecode(totalDurationSec)}
                </span>

                <button
                  type="button"
                  onClick={cycleSpeed}
                  aria-label={`Скорость воспроизведения ${playbackRate}x`}
                  className="inline-flex h-9 items-center rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-2.5 font-mono text-xs font-medium text-[var(--nb-ink)] hover:border-[var(--nb-blue)] tabular-nums whitespace-nowrap"
                >
                  {playbackRate}×
                </button>

                <button
                  type="button"
                  onClick={onToggleCaptions}
                  aria-pressed={showCaptions}
                  aria-label={
                    showCaptions ? 'Скрыть субтитры' : 'Показать субтитры'
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    showCaptions
                      ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-muted)]'
                  }`}
                >
                  <Captions className="h-4 w-4" aria-hidden="true" />
                  <span>Субтитры</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Zone: Interactive Subtitles & Outline Panel */}
        <aside className="rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)]">
          {/* Segmented panel tabs */}
          <div className="flex items-center gap-1 border-b border-[var(--nb-line)] p-2">
            <button
              type="button"
              onClick={() => setSideTab('subtitles')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                sideTab === 'subtitles'
                  ? 'bg-[var(--nb-bg)] text-[var(--nb-ink)] shadow-xs'
                  : 'text-[var(--nb-muted)] hover:text-[var(--nb-ink)]'
              }`}
            >
              Субтитры ({cues.length})
            </button>
            <button
              type="button"
              onClick={() => setSideTab('outline')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                sideTab === 'outline'
                  ? 'bg-[var(--nb-bg)] text-[var(--nb-ink)] shadow-xs'
                  : 'text-[var(--nb-muted)] hover:text-[var(--nb-ink)]'
              }`}
            >
              Слайды ({COURSE_SLIDES.length})
            </button>
          </div>

          {sideTab === 'subtitles' ? (
            <div className="p-3">
              <div className="relative mb-3">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nb-muted)]"
                  aria-hidden="true"
                />
                <label htmlFor="player-subtitle-search" className="sr-only">
                  Поиск по субтитрам
                </label>
                <input
                  id="player-subtitle-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по субтитрам (range, PHP, Робот)…"
                  className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] pl-9 pr-3 text-xs text-[var(--nb-ink)] placeholder:text-[var(--nb-muted)]"
                />
              </div>

              <div className="max-h-[540px] space-y-1 overflow-y-auto pr-1">
                {filteredCues.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--nb-muted)]">
                    По запросу «{searchQuery}» реплик не найдено.
                  </div>
                ) : (
                  filteredCues.map((cue) => {
                    const isActive = activeCue?.id === cue.id;
                    return (
                      <button
                        key={cue.id}
                        ref={isActive ? activeCueBtnRef : null}
                        type="button"
                        onClick={() => onSeek(cue.startSec + 0.05)}
                        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          isActive
                            ? 'bg-[var(--nb-blue-soft)] text-[var(--nb-ink)]'
                            : 'text-[var(--nb-muted)] hover:bg-[var(--nb-bg)] hover:text-[var(--nb-ink)]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-[11px] tabular-nums ${
                            isActive
                              ? 'font-semibold text-[var(--nb-blue)]'
                              : 'text-[var(--nb-muted)]'
                          }`}
                        >
                          {formatTimecode(cue.startSec)}
                        </span>
                        <span
                          className={`leading-relaxed ${
                            isActive ? 'font-medium text-[var(--nb-ink)]' : ''
                          }`}
                        >
                          {cue.text}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="max-h-[600px] space-y-1 overflow-y-auto p-3">
              {COURSE_SLIDES.map((slide, idx) => {
                const isActive = idx === activeSlideIndex;
                const seg = segments[idx];
                const isTopicDone = Boolean(completedTopics[slide.topicId]);
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => onSelectSlide(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isActive
                        ? 'bg-[var(--nb-blue-soft)] font-semibold text-[var(--nb-blue)]'
                        : 'text-[var(--nb-ink)] hover:bg-[var(--nb-bg)]'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="mr-1.5 font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                        {slide.topicNumber === 0
                          ? '0.0'
                          : slide.topicNumber === 11
                            ? '★'
                            : `${slide.topicNumber}.${slide.slideIndexInTopic}`}
                      </span>
                      {slide.title}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                      {isTopicDone ? '✓ ' : ''}
                      {seg ? formatTimecode(seg.startSec) : '00:00'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
