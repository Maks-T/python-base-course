import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Loader2,
  Music,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import { COURSE_SLIDES, COURSE_TOPICS } from '../data/courseData';
import { VOICE_OPTIONS, VOICE_STYLE_OPTIONS } from '../data/voiceOptions';
import {
  findActiveCue,
  formatTimecode,
  remapCuesToDuration,
  serializeSrt,
} from '../utils/srt';
import { renderSlideFrame } from '../utils/slideCanvasRenderer';
import { synthesizeSlideSpeech } from '../utils/ttsClient';
import { base64ToUint8Array, concatWavClips } from '../utils/wav';
import type {
  CourseSlide,
  SlideSegment,
  SubtitleCue,
  TtsModel,
  VideoExportOptions,
  VideoResolution,
  VideoScope,
  VoiceName,
  VoiceStyleId,
} from '../types/course';

interface VideoStudioViewProps {
  segments: SlideSegment[];
  currentSlideIndex: number;
  defaultTheme: 'light' | 'dark';
  ttsConfigured: boolean | null;
  voiceName: VoiceName;
  onChangeVoiceName: (v: VoiceName) => void;
}

interface ExportArtifact {
  videoUrl: string;
  videoSizeMb: string;
  wavUrl: string | null;
  srtText: string;
  totalDurationSec: number;
  slideCount: number;
}

const SLIDE_GAP_SEC = 0.55;

function pickSupportedVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return (
    candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ??
    'video/webm'
  );
}

export function VideoStudioView({
  segments,
  currentSlideIndex,
  defaultTheme,
  ttsConfigured,
  voiceName,
  onChangeVoiceName,
}: VideoStudioViewProps) {
  const [options, setOptions] = useState<VideoExportOptions>({
    scope: 'current',
    topicId: COURSE_TOPICS[0].id,
    resolution: '720p',
    theme: defaultTheme,
    burnSubtitles: true,
    showProgressBar: true,
    voiceName,
    styleId: 'educator',
    model: 'gemini-3.8-flash-tts',
    useVoiceover: true,
    includeNaturalBreaths: true,
  });

  useEffect(() => {
    setOptions((prev) => ({ ...prev, voiceName }));
  }, [voiceName]);

  const [previewSlideIdx, setPreviewSlideIdx] = useState(currentSlideIndex);
  const [auditionState, setAuditionState] = useState<
    'idle' | 'loading' | 'playing'
  >('idle');
  const [auditionError, setAuditionError] = useState<string | null>(null);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);

  const [jobPhase, setJobPhase] = useState<
    'idle' | 'synthesizing' | 'rendering' | 'done' | 'error'
  >('idle');
  const [jobMessage, setJobMessage] = useState('');
  const [jobProgressPct, setJobProgressPct] = useState(0);
  const [jobError, setJobError] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<ExportArtifact | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const cancelRenderFlagRef = useRef(false);

  const selectedSlides: CourseSlide[] = useMemo(() => {
    if (options.scope === 'current') {
      return [COURSE_SLIDES[previewSlideIdx] ?? COURSE_SLIDES[0]];
    }
    if (options.scope === 'demo3') {
      return COURSE_SLIDES.slice(0, 3);
    }
    if (options.scope === 'topic') {
      return COURSE_SLIDES.filter((s) => s.topicId === options.topicId);
    }
    return COURSE_SLIDES;
  }, [options.scope, options.topicId, previewSlideIdx]);

  const estimatedDurationSec = useMemo(() => {
    return selectedSlides.reduce((sum, slide) => {
      const seg = segments[slide.segmentIndex];
      const dur = seg ? Math.max(3, seg.endSec - seg.startSec) : 12;
      return sum + dur + SLIDE_GAP_SEC;
    }, 0);
  }, [selectedSlides, segments]);

  const canvasDims =
    options.resolution === '1080p'
      ? { width: 1920, height: 1080 }
      : { width: 1280, height: 720 };

  // Render live static preview frame whenever idle and settings/slide change
  useEffect(() => {
    if (jobPhase === 'rendering') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewSlide = selectedSlides[0] ?? COURSE_SLIDES[0];
    const seg = segments[previewSlide.segmentIndex];
    const sampleCue = seg?.cues[0] ?? null;

    const draw = () => {
      renderSlideFrame({
        ctx,
        width: canvasDims.width,
        height: canvasDims.height,
        slide: previewSlide,
        slideProgress: 0.55,
        courseProgress: (previewSlide.segmentIndex + 1) / COURSE_SLIDES.length,
        activeCue: sampleCue,
        theme: options.theme,
        burnSubtitles: options.burnSubtitles,
        showProgressBar: options.showProgressBar,
      });
    };

    draw();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(draw).catch(() => {});
    }
  }, [
    selectedSlides,
    segments,
    canvasDims.width,
    canvasDims.height,
    options.theme,
    options.burnSubtitles,
    options.showProgressBar,
    jobPhase,
  ]);

  // Abort in-flight work only on component unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      cancelRenderFlagRef.current = true;
      auditionAudioRef.current?.pause();
    };
  }, []);

  // Revoke exported blob URLs when replaced or unmounted
  useEffect(() => {
    return () => {
      if (artifact?.videoUrl) URL.revokeObjectURL(artifact.videoUrl);
      if (artifact?.wavUrl) URL.revokeObjectURL(artifact.wavUrl);
    };
  }, [artifact]);

  const handleAuditionVoice = async () => {
    if (auditionState === 'playing') {
      auditionAudioRef.current?.pause();
      setAuditionState('idle');
      return;
    }

    setAuditionError(null);
    setAuditionState('loading');
    const slide = selectedSlides[0] ?? COURSE_SLIDES[0];
    const seg = segments[slide.segmentIndex];
    const text =
      seg?.fullText ||
      'Привет! Сегодня я покажу курс Python, уровень 1: десять разделов и сорок шесть слайдов.';

    try {
      const clip = await synthesizeSlideSpeech({
        slideId: slide.id,
        text,
        voiceName: options.voiceName,
        styleId: options.styleId,
        model: options.model,
        includeNaturalBreaths: options.includeNaturalBreaths,
      });

      const audio = new Audio(`data:audio/wav;base64,${clip.audioBase64}`);
      auditionAudioRef.current = audio;
      audio.onended = () => setAuditionState('idle');
      audio.onerror = () => {
        setAuditionState('idle');
        setAuditionError('Браузер не смог воспроизвести аудиофрагмент.');
      };
      setAuditionState('playing');
      await audio.play();
    } catch (err) {
      setAuditionState('idle');
      setAuditionError(
        err instanceof Error ? err.message : 'Ошибка при озвучке голоса.'
      );
    }
  };

  const handleCancelJob = () => {
    cancelRenderFlagRef.current = true;
    abortControllerRef.current?.abort();
    if (
      activeRecorderRef.current &&
      activeRecorderRef.current.state !== 'inactive'
    ) {
      activeRecorderRef.current.stop();
    }
    setJobPhase('idle');
    setJobMessage('Генерация отменена.');
  };

  const handleGenerateVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (typeof MediaRecorder === 'undefined') {
      setJobPhase('error');
      setJobError(
        'Ваш браузер не поддерживает запись видео через MediaRecorder. Попробуйте Chrome или Edge.'
      );
      return;
    }

    // Revoke previous export blobs
    if (artifact?.videoUrl) URL.revokeObjectURL(artifact.videoUrl);
    if (artifact?.wavUrl) URL.revokeObjectURL(artifact.wavUrl);
    setArtifact(null);
    setJobError(null);
    cancelRenderFlagRef.current = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Step 1: Synthesize human-like Gemini 3.8 TTS voiceover for each slide (if enabled)
      const slideItems: Array<{
        slide: CourseSlide;
        durationSec: number;
        cues: SubtitleCue[];
        wavBytes: Uint8Array | null;
      }> = [];

      if (options.useVoiceover) {
        setJobPhase('synthesizing');
        for (let i = 0; i < selectedSlides.length; i++) {
          if (cancelRenderFlagRef.current) return;
          const slide = selectedSlides[i];
          const seg = segments[slide.segmentIndex];
          const text = seg?.fullText || slide.title;

          setJobMessage(
            `Озвучка голосом ${options.voiceName}: слайд ${i + 1} из ${selectedSlides.length} — «${slide.title}»`
          );
          setJobProgressPct(
            Math.round(((i + 0.15) / selectedSlides.length) * 45)
          );

          const clip = await synthesizeSlideSpeech({
            slideId: slide.id,
            text,
            voiceName: options.voiceName,
            styleId: options.styleId,
            model: options.model,
            includeNaturalBreaths: options.includeNaturalBreaths,
            signal: controller.signal,
          });

          const wavBytes = base64ToUint8Array(clip.audioBase64);
          slideItems.push({
            slide,
            durationSec: Math.max(1.2, clip.durationSec),
            cues: seg?.cues ?? [],
            wavBytes,
          });

          setJobProgressPct(
            Math.round(((i + 1) / selectedSlides.length) * 45)
          );
        }
      } else {
        for (const slide of selectedSlides) {
          const seg = segments[slide.segmentIndex];
          const origDur = seg
            ? Math.max(2.5, Math.min(8, seg.endSec - seg.startSec))
            : 4;
          slideItems.push({
            slide,
            durationSec: origDur,
            cues: seg?.cues ?? [],
            wavBytes: null,
          });
        }
      }

      if (cancelRenderFlagRef.current) return;

      // Build unified timeline & re-timed SRT
      let timelineCursor = 0;
      const timelineEntries = slideItems.map((item) => {
        const startSec = timelineCursor;
        const remapped = remapCuesToDuration(
          item.cues,
          item.durationSec,
          startSec
        );
        const endSec = startSec + item.durationSec;
        timelineCursor = endSec + SLIDE_GAP_SEC;
        return {
          ...item,
          startSec,
          endSec,
          remappedCues: remapped,
        };
      });
      const totalExportSec = Math.max(0.5, timelineCursor);
      const allRemappedCues = timelineEntries.flatMap((e) => e.remappedCues);
      const srtText = serializeSrt(allRemappedCues);

      // Build combined master WAV if voiceover was generated
      let wavUrl: string | null = null;
      const wavBuffers = slideItems
        .map((s) => s.wavBytes)
        .filter((b): b is Uint8Array => b !== null);
      if (wavBuffers.length > 0) {
        const mergedWav = concatWavClips(wavBuffers, SLIDE_GAP_SEC);
        const wavCopy = new Uint8Array(mergedWav.byteLength);
        wavCopy.set(mergedWav);
        wavUrl = URL.createObjectURL(
          new Blob([wavCopy.buffer], { type: 'audio/wav' })
        );
      }

      // Step 2: Real-time Canvas + Web Audio muxing via MediaRecorder
      setJobPhase('rendering');
      setJobMessage('Сборка HD-видео с субтитрами и звуковой дорожкой…');
      setJobProgressPct(48);

      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const destNode = audioCtx.createMediaStreamDestination();

      // Decode & schedule every slide's human voice AudioBuffer at exact startSec
      const decodedPairs: Array<{ startSec: number; buffer: AudioBuffer }> = [];
      for (const entry of timelineEntries) {
        if (entry.wavBytes) {
          const copy = new Uint8Array(entry.wavBytes.byteLength);
          copy.set(entry.wavBytes);
          const audioBuf = await audioCtx.decodeAudioData(copy.buffer);
          decodedPairs.push({ startSec: entry.startSec, buffer: audioBuf });
        }
      }

      const canvasStream = canvas.captureStream(30);
      const combinedTracks: MediaStreamTrack[] = [
        ...canvasStream.getVideoTracks(),
      ];
      if (decodedPairs.length > 0) {
        combinedTracks.push(...destNode.stream.getAudioTracks());
      }
      const combinedStream = new MediaStream(combinedTracks);

      const mimeType = pickSupportedVideoMimeType();
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: options.resolution === '1080p' ? 5_500_000 : 3_000_000,
      });
      activeRecorderRef.current = recorder;

      const recordedChunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunks.push(ev.data);
        }
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(recordedChunks, { type: mimeType }));
        };
      });

      recorder.start(250);

      // Schedule AudioBufferSourceNodes
      const audioBaseTime = audioCtx.currentTime + 0.08;
      for (const pair of decodedPairs) {
        const srcNode = audioCtx.createBufferSource();
        srcNode.buffer = pair.buffer;
        srcNode.connect(destNode);
        srcNode.start(audioBaseTime + pair.startSec);
      }

      const renderStartMs = performance.now();

      await new Promise<void>((resolve) => {
        const drawFrame = () => {
          if (cancelRenderFlagRef.current) {
            resolve();
            return;
          }
          const elapsedSec = (performance.now() - renderStartMs) / 1000;
          const clampedElapsed = Math.min(elapsedSec, totalExportSec);

          const activeEntry =
            timelineEntries.find(
              (entry, idx) =>
                clampedElapsed < entry.endSec + SLIDE_GAP_SEC ||
                idx === timelineEntries.length - 1
            ) ?? timelineEntries[timelineEntries.length - 1];

          const localSlideProgress = Math.max(
            0,
            Math.min(
              1,
              (clampedElapsed - activeEntry.startSec) /
                Math.max(0.1, activeEntry.durationSec)
            )
          );
          const activeCue = findActiveCue(
            activeEntry.remappedCues,
            clampedElapsed
          );

          renderSlideFrame({
            ctx,
            width: canvasDims.width,
            height: canvasDims.height,
            slide: activeEntry.slide,
            slideProgress: localSlideProgress,
            courseProgress: clampedElapsed / totalExportSec,
            activeCue,
            theme: options.theme,
            burnSubtitles: options.burnSubtitles,
            showProgressBar: options.showProgressBar,
          });

          const renderPct = Math.round(
            48 + (clampedElapsed / totalExportSec) * 52
          );
          setJobProgressPct(Math.min(99, renderPct));
          setJobMessage(
            `Запись видео: ${formatTimecode(clampedElapsed)} / ${formatTimecode(totalExportSec)} · ${activeEntry.slide.title}`
          );

          if (elapsedSec >= totalExportSec) {
            resolve();
            return;
          }
          window.requestAnimationFrame(drawFrame);
        };
        window.requestAnimationFrame(drawFrame);
      });

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const videoBlob = await recordingDone;
      await audioCtx.close().catch(() => {});

      if (cancelRenderFlagRef.current) return;

      const videoUrl = URL.createObjectURL(videoBlob);
      const sizeMb = (videoBlob.size / (1024 * 1024)).toFixed(1);

      setArtifact({
        videoUrl,
        videoSizeMb: sizeMb,
        wavUrl,
        srtText,
        totalDurationSec: totalExportSec,
        slideCount: selectedSlides.length,
      });
      setJobProgressPct(100);
      setJobPhase('done');
      setJobMessage('Видео готово к просмотру и скачиванию.');
    } catch (err) {
      if (cancelRenderFlagRef.current) return;
      setJobPhase('error');
      setJobError(
        err instanceof Error
          ? err.message
          : 'Произошла ошибка при генерации видео.'
      );
    }
  };

  const handleDownloadSrt = () => {
    if (!artifact) return;
    const blob = new Blob([artifact.srtText], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'python-level-1-synced.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isBusy = jobPhase === 'synthesizing' || jobPhase === 'rendering';

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--nb-line)] pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--nb-ink)] sm:text-3xl">
            Видеостудия курса
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--nb-muted)]">
            Синтез естественной человеческой озвучки по тексту субтитров и
            рендер HD-видео со слайдами, анимацией Робота и вшитыми субтитрами.
          </p>
        </div>

        <div className="text-xs text-[var(--nb-muted)] tabular-nums">
          Выбрано слайдов: <strong className="text-[var(--nb-ink)]">{selectedSlides.length}</strong>{' '}
          · Оценка длительности:{' '}
          <strong className="text-[var(--nb-ink)]">
            ~{formatTimecode(estimatedDurationSec)}
          </strong>
        </div>
      </div>

      {ttsConfigured === false && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] px-4 py-3 text-sm text-[var(--nb-red)]"
        >
          Для синтеза живого голоса укажите ключ API в панели{' '}
          <strong>Settings → Secrets</strong>. Вы всё ещё можете протестировать
          рендер видео без голосовой дорожки.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] lg:items-start">
        {/* Left Zone: Live 16:9 Canvas Stage + Rendered Video Output */}
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1 text-xs text-[var(--nb-muted)]">
              <span className="font-medium text-[var(--nb-ink)]">
                {jobPhase === 'rendering'
                  ? 'Идёт запись кадров видео…'
                  : 'Предпросмотр кадра 16:9'}
              </span>
              <span className="font-mono tabular-nums">
                {canvasDims.width}×{canvasDims.height} · 30 fps
              </span>
            </div>

            <canvas
              ref={canvasRef}
              width={canvasDims.width}
              height={canvasDims.height}
              data-testid="video-studio-canvas"
              className="block aspect-video w-full rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)]"
            />

            {/* Primary Action Bar directly beneath 16:9 preview (above the fold) */}
            <div className="mt-3 flex flex-wrap items-center gap-2.5 px-1">
              {isBusy ? (
                <button
                  type="button"
                  onClick={handleCancelJob}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--nb-red)] bg-[var(--nb-red-soft)] px-4 text-sm font-semibold text-[var(--nb-red)] transition-colors hover:opacity-90 whitespace-nowrap"
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  <span>Остановить генерацию</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerateVideo}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--nb-btn-bg)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  {options.useVoiceover ? (
                    <>
                      <Film className="h-4 w-4" aria-hidden="true" />
                      <span>Сгенерировать видео с голосом</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Собрать видео без звука</span>
                    </>
                  )}
                </button>
              )}

              {options.useVoiceover && (
                <button
                  type="button"
                  onClick={handleAuditionVoice}
                  disabled={isBusy || auditionState === 'loading'}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 text-xs font-semibold text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] disabled:opacity-50 whitespace-nowrap"
                >
                  {auditionState === 'loading' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Синтез…</span>
                    </>
                  ) : auditionState === 'playing' ? (
                    <>
                      <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Стоп</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>Прослушать голос</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {auditionError && (
              <p role="alert" className="mt-2 px-1 text-xs text-[var(--nb-red)]">
                {auditionError}
              </p>
            )}

            {/* Progress Bar during generation */}
            {(isBusy || jobPhase === 'done') && (
              <div className="mt-3 space-y-1.5 px-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[var(--nb-ink)]">
                    {jobMessage}
                  </span>
                  <span className="shrink-0 font-mono text-[var(--nb-blue)] tabular-nums">
                    {jobProgressPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--nb-grid)]">
                  <div
                    className={`h-full transition-all duration-200 ${
                      jobPhase === 'done'
                        ? 'bg-[var(--nb-green)]'
                        : 'bg-[var(--nb-blue)]'
                    }`}
                    style={{ width: `${jobProgressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {jobError && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] px-4 py-3 text-sm text-[var(--nb-red)]"
            >
              {jobError}
            </div>
          )}

          {/* Exported Video Result Card */}
          {artifact && (
            <div className="space-y-4 rounded-2xl border border-[var(--nb-green-line)] bg-[var(--nb-green-soft)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nb-green)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Готовое видео ({artifact.slideCount} сл. · {formatTimecode(artifact.totalDurationSec)} · {artifact.videoSizeMb} МБ)</span>
                </div>
              </div>

              <video
                src={artifact.videoUrl}
                controls
                playsInline
                className="aspect-video w-full rounded-xl border border-[var(--nb-line)] bg-black"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={artifact.videoUrl}
                  download={`python-course-level1-${options.resolution}.webm`}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--nb-btn-bg)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Скачать видео (.webm)</span>
                </a>

                {artifact.wavUrl && (
                  <a
                    href={artifact.wavUrl}
                    download="python-course-level1-voice.wav"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] whitespace-nowrap"
                  >
                    <Music className="h-4 w-4" aria-hidden="true" />
                    <span>Скачать озвучку (.wav)</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-4 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] whitespace-nowrap"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Синхр. субтитры (.srt)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Zone: Voice Realism & Video Export Controls */}
        <div className="space-y-5 rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-5">
          {/* 1. Scope */}
          <div className="space-y-2.5">
            <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
              1. Что включить в видео
            </h2>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'current', label: '1 слайд' },
                  { id: 'demo3', label: 'Быстрое демо (3)' },
                  { id: 'topic', label: 'Один раздел' },
                  { id: 'full', label: 'Весь курс (48)' },
                ] as Array<{ id: VideoScope; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setOptions((prev) => ({ ...prev, scope: item.id }))
                  }
                  className={`h-10 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    options.scope === item.id
                      ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)] hover:border-[var(--nb-blue)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {options.scope === 'current' && (
              <label className="block space-y-1">
                <span className="text-xs text-[var(--nb-muted)]">
                  Выберите слайд
                </span>
                <select
                  value={previewSlideIdx}
                  disabled={isBusy}
                  onChange={(e) => setPreviewSlideIdx(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs text-[var(--nb-ink)]"
                >
                  {COURSE_SLIDES.map((s, i) => (
                    <option key={s.id} value={i}>
                      {s.topicNumber === 0
                        ? 'Вступление'
                        : s.topicNumber === 11
                          ? 'Заключение'
                          : `${s.topicNumber}.${s.slideIndexInTopic}`}{' '}
                      — {s.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {options.scope === 'topic' && (
              <label className="block space-y-1">
                <span className="text-xs text-[var(--nb-muted)]">
                  Выберите раздел курса
                </span>
                <select
                  value={options.topicId}
                  disabled={isBusy}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, topicId: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs text-[var(--nb-ink)]"
                >
                  {COURSE_TOPICS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.number}. {t.title} ({t.slideIds.length} слайдов)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <hr className="border-[var(--nb-line)]" />

          {/* 2. Human-Indistinguishable Voice Settings */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
                2. Живой человеческий голос
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--nb-ink)]">
                <input
                  type="checkbox"
                  checked={options.useVoiceover}
                  disabled={isBusy}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      useVoiceover: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--nb-blue)]"
                />
                <span>Включить озвучку</span>
              </label>
            </div>

            {options.useVoiceover && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--nb-muted)]">
                    Голос диктора
                  </span>
                  <select
                    value={options.voiceName}
                    disabled={isBusy}
                    onChange={(e) => {
                      const next = e.target.value as VoiceName;
                      onChangeVoiceName(next);
                      setOptions((prev) => ({ ...prev, voiceName: next }));
                    }}
                    className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs text-[var(--nb-ink)]"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.label} · {v.gender}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[var(--nb-muted)]">
                    {VOICE_OPTIONS.find((v) => v.name === options.voiceName)?.description}
                  </p>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[var(--nb-muted)]">
                    Интонация и подача
                  </span>
                  <select
                    value={options.styleId}
                    disabled={isBusy}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        styleId: e.target.value as VoiceStyleId,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs text-[var(--nb-ink)]"
                  >
                    {VOICE_STYLE_OPTIONS.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[var(--nb-muted)]">
                    {VOICE_STYLE_OPTIONS.find((s) => s.id === options.styleId)?.description}
                  </p>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[var(--nb-muted)]">
                    Качество синтеза
                  </span>
                  <select
                    value={options.model}
                    disabled={isBusy}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        model: e.target.value as TtsModel,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 text-xs text-[var(--nb-ink)]"
                  >
                    <option value="gemini-3.8-flash-tts">
                      Максимальная естественность (Flagship TTS)
                    </option>
                    <option value="gemini-3.8-flash-lite-tts">
                      Быстрый синтез (Flash Lite TTS)
                    </option>
                  </select>
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--nb-ink)]">
                  <input
                    type="checkbox"
                    checked={options.includeNaturalBreaths}
                    disabled={isBusy}
                    onChange={(e) =>
                      setOptions((prev) => ({
                        ...prev,
                        includeNaturalBreaths: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[var(--nb-blue)]"
                  />
                  <span>Естественное дыхание и смысловые паузы</span>
                </label>
              </div>
            )}
          </div>

          <hr className="border-[var(--nb-line)]" />

          {/* 3. Video Parameters */}
          <div className="space-y-3">
            <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
              3. Параметры кадра
            </h2>

            <div className="grid grid-cols-2 gap-2">
              {(['720p', '1080p'] as VideoResolution[]).map((res) => (
                <button
                  key={res}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setOptions((prev) => ({ ...prev, resolution: res }))
                  }
                  className={`h-9 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    options.resolution === res
                      ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)]'
                  }`}
                >
                  {res === '1080p' ? '1920×1080 Full HD' : '1280×720 HD'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'light', label: 'Светлая тетрадь' },
                  { id: 'dark', label: 'Тёмная тетрадь' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setOptions((prev) => ({ ...prev, theme: t.id }))
                  }
                  className={`h-9 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    options.theme === t.id
                      ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--nb-ink)]">
                <input
                  type="checkbox"
                  checked={options.burnSubtitles}
                  disabled={isBusy}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      burnSubtitles: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--nb-blue)]"
                />
                <span>Вшить субтитры в видео</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--nb-ink)]">
                <input
                  type="checkbox"
                  checked={options.showProgressBar}
                  disabled={isBusy}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      showProgressBar: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--nb-blue)]"
                />
                <span>Полоса прогресса</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
