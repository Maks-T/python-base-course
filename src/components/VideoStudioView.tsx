import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileAudio,
  FileText,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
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
import {
  fetchTtsCacheStatus,
  synthesizeSlideSpeech,
  uint8ArrayToBase64,
  type TtsCacheStatus,
} from '../utils/ttsClient';
import {
  base64ToUint8Array,
  concatWavClips,
  encodeFloat32MonoToWav,
  mixChannelsToMono,
  sliceMonoPcmToWav,
} from '../utils/wav';
import type {
  AudioSourceMode,
  CourseSlide,
  CustomAudioTrack,
  SavedExportItem,
  SlideSegment,
  SubtitleCue,
  TtsModel,
  VideoExportArtifact,
  VideoExportFormat,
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
  ffmpegAvailable: boolean;
  voiceName: VoiceName;
  onChangeVoiceName: (v: VoiceName) => void;
  customAudio: CustomAudioTrack | null;
  customAudioLoading: boolean;
  customAudioError: string | null;
  onUploadCustomAudio: (file: File) => void;
  onClearCustomAudio: () => void;
  onRestoreBuiltInAudio?: () => void;
  artifact: VideoExportArtifact | null;
  onArtifactChange: (next: VideoExportArtifact | null) => void;
}

const SLIDE_GAP_SEC = 0.55;
const SERIAL_TTS_PAUSE_MS = 1100;

const PILOT_QUICK_JUMPS: Array<{ label: string; slideId: string }> = [
  { label: '1.3 input', slideId: 'basics-3' },
  { label: '2.4 TypeError', slideId: 'types-4' },
  { label: '5.3 range', slideId: 'loops-3' },
  { label: '6.5 ловушки', slideId: 'lists-5' },
  { label: '8.4 Робот', slideId: 'func-4' },
];

function pickSupportedVideoMimeType(): {
  mimeType: string;
  format: VideoExportFormat;
} {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/webm', format: 'webm' };
  }
  const candidates: Array<{ mimeType: string; format: VideoExportFormat }> = [
    { mimeType: 'video/webm;codecs=vp9,opus', format: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', format: 'webm' },
    { mimeType: 'video/webm', format: 'webm' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', format: 'mp4' },
    { mimeType: 'video/mp4', format: 'mp4' },
  ];
  const matched = candidates.find((c) =>
    MediaRecorder.isTypeSupported(c.mimeType)
  );
  return matched ?? { mimeType: '', format: 'webm' };
}

function triggerFileDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Отменено'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new Error('Отменено'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function VideoStudioView({
  segments,
  currentSlideIndex,
  defaultTheme,
  ttsConfigured,
  ffmpegAvailable,
  voiceName,
  onChangeVoiceName,
  customAudio,
  customAudioLoading,
  customAudioError,
  onUploadCustomAudio,
  onClearCustomAudio,
  onRestoreBuiltInAudio,
  artifact,
  onArtifactChange,
}: VideoStudioViewProps) {
  const [options, setOptions] = useState<VideoExportOptions>({
    scope: 'current',
    topicId: COURSE_TOPICS[0].id,
    resolution: '720p',
    theme: 'dark',
    burnSubtitles: false,
    showProgressBar: true,
    exportFormat: 'webm',
    voiceName: voiceName || 'Fenrir',
    styleId: 'educator',
    model: 'gemini-3.8-flash-tts',
    useVoiceover: true,
    audioSource: customAudio || customAudioLoading ? 'custom' : 'tts',
    includeNaturalBreaths: true,
  });

  // Optional per-slide custom audio overrides
  const [perSlideAudio, setPerSlideAudio] = useState<
    Record<string, CustomAudioTrack>
  >({});
  const [perSlideLoading, setPerSlideLoading] = useState(false);
  const [perSlideError, setPerSlideError] = useState<string | null>(null);
  const fullAudioInputRef = useRef<HTMLInputElement | null>(null);
  const slideAudioInputRef = useRef<HTMLInputElement | null>(null);
  const perSlideAudioRef = useRef<Record<string, CustomAudioTrack>>({});

  useEffect(() => {
    perSlideAudioRef.current = perSlideAudio;
  }, [perSlideAudio]);

  useEffect(() => {
    return () => {
      Object.values(perSlideAudioRef.current).forEach((track) => {
        URL.revokeObjectURL(track.objectUrl);
      });
    };
  }, []);

  useEffect(() => {
    setOptions((prev) => ({ ...prev, voiceName }));
  }, [voiceName]);

  // Automatically switch to 'custom' audio mode when user uploads a track
  useEffect(() => {
    if (customAudio) {
      setOptions((prev) => ({
        ...prev,
        audioSource: 'custom',
        useVoiceover: true,
      }));
    }
  }, [customAudio]);

  // Keep defaultTheme usable if user toggles it outside; studio defaults to dark for coding readability
  void defaultTheme;

  const [previewSlideIdx, setPreviewSlideIdx] = useState(currentSlideIndex);
  const [previewProgress, setPreviewProgress] = useState(0.62);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  const [cacheStatus, setCacheStatus] = useState<TtsCacheStatus>({
    cachedSlideIds: [],
    cachedCount: 0,
    totalSlides: COURSE_SLIDES.length,
    durations: {},
  });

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
  const [savedExports, setSavedExports] = useState<SavedExportItem[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultCardRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const cancelRenderFlagRef = useRef(false);

  const refreshSavedExports = useCallback(() => {
    fetch('/api/exports')
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data: { items?: SavedExportItem[] }) => {
        if (Array.isArray(data.items)) {
          setSavedExports(data.items);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshSavedExports();
  }, [refreshSavedExports]);

  const refreshDiskCache = useCallback(() => {
    fetchTtsCacheStatus({
      voiceName: options.voiceName,
      styleId: options.styleId,
      model: options.model,
      includeNaturalBreaths: options.includeNaturalBreaths,
    }).then(setCacheStatus);
  }, [
    options.voiceName,
    options.styleId,
    options.model,
    options.includeNaturalBreaths,
  ]);

  useEffect(() => {
    refreshDiskCache();
  }, [refreshDiskCache]);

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

  const previewSlide = selectedSlides[0] ?? COURSE_SLIDES[0];

  const getCustomSlideRange = useCallback(
    (slide: CourseSlide): { startSec: number; endSec: number } | null => {
      if (!customAudio) return null;
      const mapped = customAudio.slideRanges?.[slide.id];
      if (mapped) {
        return {
          startSec: Math.min(mapped.startSec, customAudio.durationSec),
          endSec: Math.min(mapped.endSec, customAudio.durationSec),
        };
      }
      const seg = segments[slide.segmentIndex];
      if (
        options.scope === 'current' &&
        customAudio.durationSec < (seg?.startSec ?? 0) + 1
      ) {
        return { startSec: 0, endSec: customAudio.durationSec };
      }
      if (!seg) return { startSec: 0, endSec: customAudio.durationSec };
      return {
        startSec: Math.min(seg.startSec, customAudio.durationSec),
        endSec: Math.min(seg.endSec, customAudio.durationSec),
      };
    },
    [customAudio, segments, options.scope]
  );

  const getCustomSlideDurationSec = useCallback(
    (slide: CourseSlide): number | null => {
      const override = perSlideAudio[slide.id];
      if (override) return Math.max(1.5, override.durationSec);
      const range = getCustomSlideRange(slide);
      if (!range) return null;
      const span = range.endSec - range.startSec;
      return span >= 0.2 ? Math.max(1.5, span) : null;
    },
    [perSlideAudio, getCustomSlideRange]
  );

  const previewSlideDurationSec = useMemo(() => {
    if (options.audioSource === 'custom') {
      const customDur = getCustomSlideDurationSec(previewSlide);
      if (customDur) return customDur;
    }
    const cachedDur = cacheStatus.durations[previewSlide.id];
    if (cachedDur && cachedDur > 1) return cachedDur;
    const seg = segments[previewSlide.segmentIndex];
    return seg ? Math.max(6, seg.endSec - seg.startSec) : 14;
  }, [
    options.audioSource,
    getCustomSlideDurationSec,
    previewSlide,
    segments,
    cacheStatus.durations,
  ]);

  const estimatedDurationSec = useMemo(() => {
    return selectedSlides.reduce((sum, slide) => {
      const customDur =
        options.audioSource === 'custom'
          ? getCustomSlideDurationSec(slide)
          : null;
      const cachedDur = cacheStatus.durations[slide.id];
      const seg = segments[slide.segmentIndex];
      const dur =
        customDur ??
        (cachedDur || (seg ? Math.max(3, seg.endSec - seg.startSec) : 12));
      return sum + dur + SLIDE_GAP_SEC;
    }, 0);
  }, [
    selectedSlides,
    options.audioSource,
    getCustomSlideDurationSec,
    segments,
    cacheStatus.durations,
  ]);

  const canvasDims =
    options.resolution === '1080p'
      ? { width: 1920, height: 1080 }
      : { width: 1280, height: 720 };

  // Animate preview loop when user clicks Play Preview
  useEffect(() => {
    if (!isPreviewPlaying || jobPhase === 'rendering') return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = (now - lastTs) / 1000;
      lastTs = now;
      setPreviewProgress((prev) => {
        const next = prev + dtSec / Math.max(4, previewSlideDurationSec);
        if (next >= 1) return 0;
        return next;
      });
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPreviewPlaying, jobPhase, previewSlideDurationSec]);

  // Render live dynamic preview frame whenever idle and settings/slide/progress change
  useEffect(() => {
    if (jobPhase === 'rendering') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const seg = segments[previewSlide.segmentIndex];
    const remapped = seg
      ? remapCuesToDuration(seg.cues, previewSlideDurationSec, 0)
      : [];
    const activeCue = findActiveCue(
      remapped,
      previewProgress * previewSlideDurationSec
    );

    const draw = () => {
      renderSlideFrame({
        ctx,
        width: canvasDims.width,
        height: canvasDims.height,
        slide: previewSlide,
        slideProgress: previewProgress,
        slideDurationSec: previewSlideDurationSec,
        courseProgress: (previewSlide.segmentIndex + 1) / COURSE_SLIDES.length,
        activeCue,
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
    previewSlide,
    previewProgress,
    previewSlideDurationSec,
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

  // Scroll newly completed export result card into view so download buttons are unmistakable
  useEffect(() => {
    if (artifact && jobPhase === 'done' && resultCardRef.current) {
      resultCardRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [artifact, jobPhase]);

  const handleQuickJump = (slideId: string) => {
    const idx = COURSE_SLIDES.findIndex((s) => s.id === slideId);
    if (idx < 0) return;
    setOptions((prev) => ({ ...prev, scope: 'current' }));
    setPreviewSlideIdx(idx);
    setPreviewProgress(0.68);
    setIsPreviewPlaying(false);
  };

  const handleUploadPerSlideAudio = async (slideId: string, file: File) => {
    setPerSlideError(null);
    if (file.size > 100 * 1024 * 1024) {
      setPerSlideError('Файл для слайда слишком большой (максимум 100 МБ).');
      return;
    }
    setPerSlideLoading(true);
    let tempUrl: string | null = null;
    try {
      const arrayBuf = await file.arrayBuffer();
      const audioCtx = new AudioContext();
      let decoded: AudioBuffer;
      try {
        decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      } finally {
        await audioCtx.close().catch(() => {});
      }
      const channels: Float32Array[] = [];
      for (let c = 0; c < decoded.numberOfChannels; c++) {
        channels.push(decoded.getChannelData(c));
      }
      const monoSamples = mixChannelsToMono(channels);
      tempUrl = URL.createObjectURL(file);

      setPerSlideAudio((prev) => {
        if (prev[slideId]) URL.revokeObjectURL(prev[slideId].objectUrl);
        return {
          ...prev,
          [slideId]: {
            fileName: file.name,
            objectUrl: tempUrl!,
            durationSec: decoded.duration,
            sampleRate: decoded.sampleRate,
            monoSamples,
          },
        };
      });
      setOptions((prev) => ({
        ...prev,
        audioSource: 'custom',
        useVoiceover: true,
      }));
    } catch {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      setPerSlideError(
        'Не удалось декодировать аудиофайл слайда. Поддерживаются MP3, WAV, M4A, OGG, WebM.'
      );
    } finally {
      setPerSlideLoading(false);
    }
  };

  const handleClearPerSlideAudio = (slideId: string) => {
    setPerSlideAudio((prev) => {
      const existing = prev[slideId];
      if (existing) URL.revokeObjectURL(existing.objectUrl);
      const next = { ...prev };
      delete next[slideId];
      return next;
    });
  };

  const handleAuditionVoice = async () => {
    if (auditionState === 'playing') {
      auditionAudioRef.current?.pause();
      setAuditionState('idle');
      return;
    }

    setAuditionError(null);
    const slide = previewSlide;

    // In custom audio mode, audition the loaded clip or sliced segment directly
    if (options.audioSource === 'custom') {
      const override = perSlideAudio[slide.id];
      let audioSrc: string | null = null;
      let revokeAfter = false;

      if (override) {
        audioSrc = override.objectUrl;
      } else if (customAudio) {
        const range = getCustomSlideRange(slide);
        const startSec = range?.startSec ?? 0;
        const endSec = range?.endSec ?? customAudio.durationSec;
        const { wavBytes, durationSec } = sliceMonoPcmToWav(
          customAudio.monoSamples,
          customAudio.sampleRate,
          startSec,
          endSec
        );
        if (durationSec < 0.15) {
          setAuditionError(
            'Загруженный аудиофайл короче таймкода этого слайда.'
          );
          return;
        }
        const copy = new Uint8Array(wavBytes.byteLength);
        copy.set(wavBytes);
        audioSrc = URL.createObjectURL(
          new Blob([copy.buffer], { type: 'audio/wav' })
        );
        revokeAfter = true;
      } else {
        setAuditionError('Сначала загрузите готовый аудиофайл.');
        return;
      }

      const audio = new Audio(audioSrc);
      auditionAudioRef.current = audio;
      audio.onended = () => {
        setAuditionState('idle');
        if (revokeAfter && audioSrc) URL.revokeObjectURL(audioSrc);
      };
      audio.onerror = () => {
        setAuditionState('idle');
        if (revokeAfter && audioSrc) URL.revokeObjectURL(audioSrc);
        setAuditionError('Браузер не смог воспроизвести фрагмент аудио.');
      };
      setAuditionState('playing');
      await audio.play();
      return;
    }

    setAuditionState('loading');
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

      refreshDiskCache();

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
    setJobMessage('Операция остановлена. Уже озвученные слайды сохранены на диске.');
    refreshDiskCache();
  };

  /**
   * Pre-synthesizes all remaining uncached slides of the 48-slide course one by one
   * with a safe pause, automatically resuming from disk cache.
   */
  const handleSynthesizeCourseQueue = async () => {
    setJobError(null);
    cancelRenderFlagRef.current = false;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setJobPhase('synthesizing');
      const cachedSet = new Set(cacheStatus.cachedSlideIds);
      let doneCount = cachedSet.size;

      for (let i = 0; i < COURSE_SLIDES.length; i++) {
        if (cancelRenderFlagRef.current) return;
        const slide = COURSE_SLIDES[i];
        if (cachedSet.has(slide.id)) continue;

        const seg = segments[slide.segmentIndex];
        const text = seg?.fullText || slide.title;

        setJobMessage(
          `Озвучено ${doneCount} из ${COURSE_SLIDES.length} · синтез «${slide.title}» (при 429 ждём до 60 сек)…`
        );
        setJobProgressPct(Math.round((doneCount / COURSE_SLIDES.length) * 100));

        const clip = await synthesizeSlideSpeech({
          slideId: slide.id,
          text,
          voiceName: options.voiceName,
          styleId: options.styleId,
          model: options.model,
          includeNaturalBreaths: options.includeNaturalBreaths,
          signal: controller.signal,
        });

        doneCount += 1;
        cachedSet.add(slide.id);
        setJobProgressPct(Math.round((doneCount / COURSE_SLIDES.length) * 100));
        refreshDiskCache();

        if (!clip.cached && i < COURSE_SLIDES.length - 1) {
          await sleepAbortable(SERIAL_TTS_PAUSE_MS, controller.signal);
        }
      }

      setJobPhase('done');
      setJobProgressPct(100);
      setJobMessage(`Озвучено ${COURSE_SLIDES.length} из ${COURSE_SLIDES.length} слайдов. Все WAV сохранены на диске.`);
    } catch (err) {
      if (cancelRenderFlagRef.current) return;
      setJobPhase('error');
      setJobError(
        err instanceof Error
          ? err.message
          : 'Ошибка пакетной озвучки. Нажмите «Продолжить озвучку», чтобы доделать оставшиеся слайды.'
      );
      refreshDiskCache();
    }
  };

  const handleGenerateVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const useMp4 = options.exportFormat === 'mp4' && ffmpegAvailable;

    if (!useMp4 && typeof MediaRecorder === 'undefined') {
      setJobPhase('error');
      setJobError(
        'Ваш браузер не поддерживает запись видео через MediaRecorder. Попробуйте режим MP4 или Chrome/Edge.'
      );
      return;
    }

    onArtifactChange(null);
    setJobError(null);
    setIsPreviewPlaying(false);
    cancelRenderFlagRef.current = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Step 1: Strictly serial TTS synthesis with disk cache & inter-request pause
      const slideItems: Array<{
        slide: CourseSlide;
        durationSec: number;
        cues: SubtitleCue[];
        wavBytes: Uint8Array | null;
      }> = [];

      if (options.audioSource === 'custom') {
        const hasAnyCustom =
          Boolean(customAudio) ||
          selectedSlides.some((s) => Boolean(perSlideAudio[s.id]));
        if (!hasAnyCustom) {
          throw new Error(
            'Сначала загрузите готовый аудиофайл (.mp3, .wav, .m4a) в блоке «2. Источник озвучки».'
          );
        }

        setJobPhase('synthesizing');
        for (let i = 0; i < selectedSlides.length; i++) {
          if (cancelRenderFlagRef.current) return;
          const slide = selectedSlides[i];
          const seg = segments[slide.segmentIndex];

          setJobMessage(
            `Нарезка готового аудио: слайд ${i + 1} из ${selectedSlides.length} — «${slide.title}»`
          );
          setJobProgressPct(
            Math.round(((i + 1) / selectedSlides.length) * 45)
          );

          const slideOverride = perSlideAudio[slide.id];
          if (slideOverride) {
            const wavBytes = encodeFloat32MonoToWav(
              slideOverride.monoSamples,
              slideOverride.sampleRate
            );
            slideItems.push({
              slide,
              durationSec: Math.max(1.5, slideOverride.durationSec),
              cues: seg?.cues ?? [],
              wavBytes,
            });
          } else if (customAudio) {
            const range = getCustomSlideRange(slide);
            const startSec = range?.startSec ?? 0;
            const endSec = range?.endSec ?? customAudio.durationSec;
            const { wavBytes, durationSec } = sliceMonoPcmToWav(
              customAudio.monoSamples,
              customAudio.sampleRate,
              startSec,
              endSec
            );
            if (durationSec >= 0.2) {
              slideItems.push({
                slide,
                durationSec: Math.max(1.5, durationSec),
                cues: seg?.cues ?? [],
                wavBytes,
              });
            } else {
              const fallbackDur = seg
                ? Math.max(3, Math.min(4.5, seg.endSec - seg.startSec))
                : 3.5;
              slideItems.push({
                slide,
                durationSec: fallbackDur,
                cues: seg?.cues ?? [],
                wavBytes: null,
              });
            }
          } else {
            const fallbackDur = seg
              ? Math.max(3, Math.min(4.5, seg.endSec - seg.startSec))
              : 3.5;
            slideItems.push({
              slide,
              durationSec: fallbackDur,
              cues: seg?.cues ?? [],
              wavBytes: null,
            });
          }
        }
      } else if (options.audioSource === 'tts') {
        setJobPhase('synthesizing');
        for (let i = 0; i < selectedSlides.length; i++) {
          if (cancelRenderFlagRef.current) return;
          const slide = selectedSlides[i];
          const seg = segments[slide.segmentIndex];
          const text = seg?.fullText || slide.title;

          setJobMessage(
            `Озвучка ${i + 1} из ${selectedSlides.length} (${options.voiceName}) — «${slide.title}»`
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
            durationSec: Math.max(1.5, clip.durationSec),
            cues: seg?.cues ?? [],
            wavBytes,
          });

          setJobProgressPct(
            Math.round(((i + 1) / selectedSlides.length) * 45)
          );

          if (!clip.cached && i < selectedSlides.length - 1) {
            await sleepAbortable(SERIAL_TTS_PAUSE_MS, controller.signal);
          }
        }
        refreshDiskCache();
      } else {
        for (const slide of selectedSlides) {
          const seg = segments[slide.segmentIndex];
          const origDur = seg
            ? Math.max(3, Math.min(4.5, seg.endSec - seg.startSec))
            : 3.5;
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
      let mergedWavBytes: Uint8Array | null = null;
      const wavBuffers = slideItems
        .map((s) => s.wavBytes)
        .filter((b): b is Uint8Array => b !== null);
      if (wavBuffers.length > 0) {
        mergedWavBytes = concatWavClips(wavBuffers, SLIDE_GAP_SEC);
        const wavCopy = new Uint8Array(mergedWavBytes.byteLength);
        wavCopy.set(mergedWavBytes);
        wavUrl = URL.createObjectURL(
          new Blob([wavCopy.buffer], { type: 'audio/wav' })
        );
      }

      const renderFrameAtTime = (clampedElapsed: number) => {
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
          slideDurationSec: activeEntry.durationSec,
          courseProgress: clampedElapsed / totalExportSec,
          activeCue,
          theme: options.theme,
          burnSubtitles: options.burnSubtitles,
          showProgressBar: options.showProgressBar,
        });

        return activeEntry;
      };

      // Step 2A: Optional Server-Side Frame-by-Frame MP4 Assembly (H.264 + AAC 192k)
      if (useMp4) {
        setJobPhase('rendering');
        setJobMessage('Инициализация покадровой сборки MP4 (H.264 + AAC)…');
        setJobProgressPct(48);

        const fps = 30;
        const startRes = await fetch('/api/mp4/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            width: canvasDims.width,
            height: canvasDims.height,
            fps,
          }),
        });
        const startJson = (await startRes.json()) as {
          jobId?: string;
          error?: string;
        };
        if (!startRes.ok || !startJson.jobId) {
          throw new Error(
            startJson.error || 'Не удалось запустить покадровую сборку MP4.'
          );
        }
        const jobId = startJson.jobId;
        const totalFrames = Math.max(1, Math.ceil(totalExportSec * fps));
        const batchSize = 45;
        let batch: string[] = [];
        let batchStart = 0;

        for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
          if (cancelRenderFlagRef.current) return;
          const tSec = Math.min(totalExportSec, frameIdx / fps);
          const activeEntry = renderFrameAtTime(tSec);
          batch.push(canvas.toDataURL('image/jpeg', 0.86));

          if (batch.length >= batchSize || frameIdx === totalFrames - 1) {
            const batchRes = await fetch(`/api/mp4/${jobId}/frames`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({ startIndex: batchStart, frames: batch }),
            });
            if (!batchRes.ok) {
              const errJson = (await batchRes.json().catch(() => ({}))) as {
                error?: string;
              };
              throw new Error(
                errJson.error || 'Ошибка отправки кадров на сервер.'
              );
            }
            batchStart = frameIdx + 1;
            batch = [];

            const pct = Math.round(48 + (frameIdx / totalFrames) * 42);
            setJobProgressPct(Math.min(90, pct));
            setJobMessage(
              `Покадровый рендер MP4: кадр ${frameIdx + 1} / ${totalFrames} · ${activeEntry.slide.title}`
            );
            // Yield to browser paint loop
            await new Promise((r) => window.setTimeout(r, 0));
          }
        }

        setJobMessage('Кодирование H.264 + AAC 192k через ffmpeg…');
        setJobProgressPct(93);

        const audioBase64 = mergedWavBytes
          ? uint8ArrayToBase64(mergedWavBytes)
          : undefined;

        const finRes = await fetch(`/api/mp4/${jobId}/finalize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ fps, audioBase64 }),
        });
        const finJson = (await finRes.json()) as {
          downloadUrl?: string;
          sizeBytes?: number;
          error?: string;
        };
        if (!finRes.ok || !finJson.downloadUrl) {
          throw new Error(finJson.error || 'Ошибка финализации MP4.');
        }

        const sizeMb = ((finJson.sizeBytes ?? 0) / (1024 * 1024)).toFixed(1);
        const mp4FileName = `python-course-level1-${options.resolution}.mp4`;
        onArtifactChange({
          videoUrl: finJson.downloadUrl,
          downloadUrl: finJson.downloadUrl,
          fileName: mp4FileName,
          isBlobUrl: false,
          format: 'mp4',
          videoSizeMb: sizeMb,
          wavUrl,
          srtText,
          totalDurationSec: totalExportSec,
          slideCount: selectedSlides.length,
          createdAt: Date.now(),
        });
        setJobProgressPct(100);
        setJobPhase('done');
        setJobMessage('MP4 (H.264 + AAC) готов к просмотру и скачиванию.');
        return;
      }

      // Step 2B: Real-Time Browser WebM/MP4 MediaRecorder Export
      setJobPhase('rendering');
      setJobMessage('Сборка динамического HD-видео (.webm) с анимацией кода…');
      setJobProgressPct(48);

      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const destNode = audioCtx.createMediaStreamDestination();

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

      const picked = pickSupportedVideoMimeType();
      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond:
          options.resolution === '1080p' ? 5_500_000 : 3_000_000,
      };
      if (picked.mimeType) {
        recorderOptions.mimeType = picked.mimeType;
      }
      const recorder = new MediaRecorder(combinedStream, recorderOptions);
      activeRecorderRef.current = recorder;

      const recordedChunks: Blob[] = [];
      let recorderError: string | null = null;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunks.push(ev.data);
        }
      };
      recorder.onerror = () => {
        recorderError = 'Браузер прервал запись MediaRecorder.';
      };

      const finalMimeType = picked.mimeType || recorder.mimeType || 'video/webm';
      const finalFormat: VideoExportFormat =
        finalMimeType.includes('mp4') ? 'mp4' : picked.format;

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(recordedChunks, { type: finalMimeType }));
        };
      });

      recorder.start(250);

      const audioBaseTime = audioCtx.currentTime + 0.08;
      for (const pair of decodedPairs) {
        const srcNode = audioCtx.createBufferSource();
        srcNode.buffer = pair.buffer;
        srcNode.connect(destNode);
        srcNode.start(audioBaseTime + pair.startSec);
      }

      const renderStartMs = performance.now();

      await new Promise<void>((resolve) => {
        let finished = false;
        let rafId = 0;
        const finish = () => {
          if (finished) return;
          finished = true;
          window.cancelAnimationFrame(rafId);
          window.clearInterval(fallbackTimer);
          resolve();
        };

        const stepFrame = () => {
          if (finished) return;
          if (cancelRenderFlagRef.current || recorderError) {
            finish();
            return;
          }
          const elapsedSec = (performance.now() - renderStartMs) / 1000;
          const clampedElapsed = Math.min(elapsedSec, totalExportSec);
          const activeEntry = renderFrameAtTime(clampedElapsed);

          const renderPct = Math.round(
            48 + (clampedElapsed / totalExportSec) * 51
          );
          setJobProgressPct(Math.min(99, renderPct));
          setJobMessage(
            `Запись видео: ${formatTimecode(clampedElapsed)} / ${formatTimecode(totalExportSec)} · ${activeEntry.slide.title}`
          );

          if (elapsedSec >= totalExportSec) {
            finish();
          }
        };

        const rafLoop = () => {
          stepFrame();
          if (!finished) {
            rafId = window.requestAnimationFrame(rafLoop);
          }
        };

        // Keep rendering & finish reliably even if browser throttles rAF in a background tab
        const fallbackTimer = window.setInterval(stepFrame, 120);
        rafId = window.requestAnimationFrame(rafLoop);
      });

      let videoBlob: Blob;
      if (recorder.state !== 'inactive') {
        recorder.stop();
        videoBlob = await recordingDone;
      } else {
        videoBlob = new Blob(recordedChunks, { type: finalMimeType });
      }
      await audioCtx.close().catch(() => {});

      if (cancelRenderFlagRef.current) return;
      if (recorderError) {
        throw new Error(recorderError);
      }
      if (videoBlob.size === 0) {
        throw new Error(
          'Запись завершилась с пустым файлом (0 байт). Попробуйте снова в активной вкладке браузера.'
        );
      }

      const videoUrl = URL.createObjectURL(videoBlob);
      const sizeMb = (videoBlob.size / (1024 * 1024)).toFixed(1);
      const fileName = `python-course-level1-${options.resolution}.${finalFormat}`;

      const initialArtifact: VideoExportArtifact = {
        videoUrl,
        downloadUrl: videoUrl,
        fileName,
        isBlobUrl: true,
        format: finalFormat,
        videoSizeMb: sizeMb,
        wavUrl,
        srtText,
        totalDurationSec: totalExportSec,
        slideCount: selectedSlides.length,
        createdAt: Date.now(),
      };
      onArtifactChange(initialArtifact);
      setJobProgressPct(100);
      setJobPhase('done');
      setJobMessage('Видео готово! Нажмите «Скачать видео» ниже.');

      // Persist on server in background so it survives tab switches/reloads and has a direct HTTP download link
      fetch(
        `/api/exports?format=${finalFormat}&resolution=${options.resolution}&durationSec=${totalExportSec.toFixed(2)}&slideCount=${selectedSlides.length}`,
        {
          method: 'POST',
          headers: { 'Content-Type': finalMimeType },
          body: videoBlob,
        }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((saved: SavedExportItem | null) => {
          if (!saved?.id) return;
          refreshSavedExports();
          onArtifactChange({
            ...initialArtifact,
            id: saved.id,
            downloadUrl: saved.downloadUrl,
          });
        })
        .catch(() => {});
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

  const handleDeleteSavedExport = async (id: string) => {
    try {
      await fetch(`/api/exports/${id}`, { method: 'DELETE' });
      setSavedExports((prev) => prev.filter((item) => item.id !== id));
    } catch {
      // ignore delete errors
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
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--nb-line)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--nb-ink)] sm:text-3xl">
            Видеостудия курса
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--nb-muted)]">
            Динамический набор кода, подсветка строк, живой терминал Python 3.12,
            анимация Робота и человеческая озвучка для всех 48 слайдов.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--nb-muted)] tabular-nums">
          <span>
            Кэш на диске:{' '}
            <strong className="text-[var(--nb-ink)]" data-testid="tts-cache-counter">
              Озвучено {cacheStatus.cachedCount} из {cacheStatus.totalSlides}
            </strong>
          </span>
          <span>
            Слайдов:{' '}
            <strong className="text-[var(--nb-ink)]">{selectedSlides.length}</strong>{' '}
            · ~{formatTimecode(estimatedDurationSec)}
          </span>
        </div>
      </div>

      {ttsConfigured === false && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] px-4 py-3 text-sm text-[var(--nb-red)]"
        >
          Для синтеза живого голоса укажите ключ API в панели{' '}
          <strong>Settings → Secrets</strong>. Вы всё ещё можете протестировать
          динамический рендер видео без голосовой дорожки.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.48fr)_minmax(340px,1fr)] lg:items-start">
        {/* Left Zone: Live 16:9 Animated Canvas Stage + Scrubber + Export Result */}
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--nb-muted)]">
              <span className="font-medium text-[var(--nb-ink)]">
                {jobPhase === 'rendering'
                  ? 'Идёт запись кадров видео…'
                  : `Сцена: ${previewSlide.topicNumber === 0 ? 'Вступление' : previewSlide.topicNumber === 11 ? 'Заключение' : `${previewSlide.topicNumber}.${previewSlide.slideIndexInTopic}`} — ${previewSlide.title}`}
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
              className="block aspect-video w-full rounded-xl border border-[var(--nb-line)] bg-[#0f1626]"
            />

            {/* Interactive Live Animation Preview Scrubber + Pilot Scene Chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2.5 px-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setIsPreviewPlaying((p) => !p)}
                data-testid="preview-anim-toggle"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] disabled:opacity-50 whitespace-nowrap"
              >
                {isPreviewPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Пауза</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Превью анимации</span>
                  </>
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(previewProgress * 100)}
                disabled={isBusy}
                aria-label="Время внутри сцены"
                data-testid="preview-scrubber"
                onChange={(e) => {
                  setIsPreviewPlaying(false);
                  setPreviewProgress(Number(e.target.value) / 100);
                }}
                className="h-1.5 flex-1 cursor-pointer accent-[var(--nb-blue)]"
              />

              <span className="w-10 text-right font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                {Math.round(previewProgress * 100)}%
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
              <span className="text-[11px] text-[var(--nb-muted)]">
                Ключевые сцены:
              </span>
              {PILOT_QUICK_JUMPS.map((item) => {
                const isActive = previewSlide.id === item.slideId;
                return (
                  <button
                    key={item.slideId}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleQuickJump(item.slideId)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                        : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-muted)] hover:border-[var(--nb-blue)] hover:text-[var(--nb-ink)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Primary Action Bar directly beneath 16:9 preview (above the fold) */}
            <div className="mt-3 flex flex-wrap items-center gap-2.5 px-1">
              {isBusy ? (
                <button
                  type="button"
                  onClick={handleCancelJob}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--nb-red)] bg-[var(--nb-red-soft)] px-4 text-sm font-semibold text-[var(--nb-red)] transition-colors hover:opacity-90 whitespace-nowrap"
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  <span>Остановить</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerateVideo}
                  data-testid="generate-video-btn"
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--nb-btn-bg)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  {options.audioSource !== 'none' ? (
                    <>
                      <Film className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Собрать видео (
                        {options.exportFormat === 'mp4' && ffmpegAvailable
                          ? 'MP4'
                          : 'WebM'}
                        )
                      </span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Собрать без звука (
                        {options.exportFormat === 'mp4' && ffmpegAvailable
                          ? 'MP4'
                          : 'WebM'}
                        )
                      </span>
                    </>
                  )}
                </button>
              )}

              {options.audioSource !== 'none' && (
                <button
                  type="button"
                  onClick={handleAuditionVoice}
                  disabled={
                    isBusy ||
                    auditionState === 'loading' ||
                    (options.audioSource === 'custom' &&
                      !customAudio &&
                      !perSlideAudio[previewSlide.id])
                  }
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
                      <span>
                        {options.audioSource === 'custom'
                          ? 'Прослушать слайд'
                          : 'Прослушать голос'}
                      </span>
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

            {/* Instant Above-The-Fold Download Strip directly under Action Bar when video is ready */}
            {artifact && !isBusy && (
              <div
                data-testid="quick-download-bar"
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--nb-green)] bg-[var(--nb-green-soft)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--nb-green)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Видео готово ({artifact.format.toUpperCase()} ·{' '}
                    {formatTimecode(artifact.totalDurationSec)} ·{' '}
                    {artifact.videoSizeMb} МБ)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="quick-download-video-btn"
                    onClick={() =>
                      triggerFileDownload(artifact.downloadUrl, artifact.fileName)
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--nb-green)] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Скачать видео (.{artifact.format})</span>
                  </button>
                  {artifact.wavUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          artifact.wavUrl!,
                          'python-course-level1-voice.wav'
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-green)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)] hover:opacity-90 whitespace-nowrap"
                    >
                      <Music className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>.wav</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadSrt}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--nb-green)] bg-[var(--nb-bg)] px-2.5 text-xs font-medium text-[var(--nb-ink)] hover:opacity-90 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>.srt</span>
                  </button>
                </div>
              </div>
            )}

            {/* Progress Bar during generation or batch synthesis */}
            {(isBusy || (jobPhase === 'done' && !artifact)) && (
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

          {/* Exported Video Result Card (Download buttons placed ABOVE the video player) */}
          {artifact && (
            <div
              ref={resultCardRef}
              data-testid="export-result-card"
              className="space-y-3.5 rounded-2xl border border-[var(--nb-green-line)] bg-[var(--nb-green-soft)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--nb-green)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Готовое видео ({artifact.format.toUpperCase()} · {artifact.slideCount} сл. ·{' '}
                    {formatTimecode(artifact.totalDurationSec)} · {artifact.videoSizeMb} МБ)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={artifact.downloadUrl}
                  download={artifact.fileName}
                  data-testid="download-video-link"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--nb-btn-bg)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Скачать видео (.{artifact.format})</span>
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
                  <span>Отдельные субтитры (.srt)</span>
                </button>
              </div>

              <video
                src={artifact.videoUrl}
                controls
                playsInline
                className="aspect-video w-full rounded-xl border border-[var(--nb-line)] bg-black"
              />
            </div>
          )}

          {/* Persistent Saved Video Exports (survives tab switches and page refresh) */}
          {savedExports.length > 0 && (
            <div
              data-testid="saved-exports-list"
              className="space-y-2.5 rounded-2xl border border-[var(--nb-line)] bg-[var(--nb-surface)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
                  Сохранённые видео ({savedExports.length})
                </h2>
                <span className="text-[11px] text-[var(--nb-muted)]">
                  Доступны для скачивания в любой момент
                </span>
              </div>

              <div className="space-y-2">
                {savedExports.map((item) => {
                  const sizeMb = (item.sizeBytes / (1024 * 1024)).toFixed(1);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--nb-ink)]">
                          {item.fileName}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                          {item.slideCount} сл. · {formatTimecode(item.durationSec)} ·{' '}
                          {sizeMb} МБ · {item.format.toUpperCase()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={item.downloadUrl}
                          download={item.fileName}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--nb-btn-bg)] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Скачать</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedExport(item.id)}
                          aria-label={`Удалить ${item.fileName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--nb-line)] text-[var(--nb-muted)] hover:border-[var(--nb-red)] hover:text-[var(--nb-red)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Zone: Voice Reliability, Disk Resume & Video Export Controls */}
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
                  onChange={(e) => {
                    setPreviewSlideIdx(Number(e.target.value));
                    setPreviewProgress(0.65);
                  }}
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
                      {t.number}. {t.title} ({t.slideIds.length} сл.)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <hr className="border-[var(--nb-line)]" />

          {/* 2. Audio Source: Gemini TTS / Ready-Made Audio / Silent */}
          <div className="space-y-3">
            <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
              2. Источник озвучки
            </h2>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'tts', label: 'Синтез Gemini' },
                  { id: 'custom', label: 'Готовое аудио' },
                  { id: 'none', label: 'Без звука' },
                ] as Array<{ id: AudioSourceMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  disabled={isBusy}
                  data-testid={`audio-source-${mode.id}`}
                  onClick={() =>
                    setOptions((prev) => ({
                      ...prev,
                      audioSource: mode.id,
                      useVoiceover: mode.id !== 'none',
                    }))
                  }
                  className={`h-9 rounded-lg border px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    options.audioSource === mode.id
                      ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                      : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)] hover:border-[var(--nb-blue)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {options.audioSource === 'custom' && (
              <div className="space-y-3 rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] p-3.5">
                <input
                  ref={fullAudioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                  className="hidden"
                  data-testid="studio-custom-audio-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadCustomAudio(file);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={slideAudioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
                  className="hidden"
                  data-testid="studio-slide-audio-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadPerSlideAudio(previewSlide.id, file);
                    e.target.value = '';
                  }}
                />

                {customAudio ? (
                  <div className="space-y-2.5" data-testid="studio-loaded-audio-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileAudio
                          className="h-4 w-4 shrink-0 text-[var(--nb-green)]"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p
                            className="truncate text-xs font-semibold text-[var(--nb-ink)]"
                            title={customAudio.fileName}
                          >
                            {customAudio.fileName}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                            Длительность: {formatTimecode(customAudio.durationSec)} ·{' '}
                            {Math.round(customAudio.sampleRate / 1000)} кГц
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={onClearCustomAudio}
                        aria-label="Удалить аудиофайл"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--nb-line)] text-[var(--nb-muted)] hover:border-[var(--nb-red)] hover:text-[var(--nb-red)]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <audio
                      src={customAudio.objectUrl}
                      controls
                      className="h-8 w-full"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--nb-muted)]">
                        {customAudio.isBuiltIn
                          ? 'Обе части (Вступление–5.5 и 5.6–Заключение) синхронизированы по всем 48 слайдам.'
                          : 'Автонарезка по таймкодам SRT для всех 48 слайдов.'}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {!customAudio.isBuiltIn && onRestoreBuiltInAudio && (
                          <button
                            type="button"
                            disabled={isBusy || customAudioLoading}
                            onClick={onRestoreBuiltInAudio}
                            className="shrink-0 text-[11px] font-medium text-[var(--nb-green)] hover:underline"
                          >
                            Встроенная озвучка
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy || customAudioLoading}
                          onClick={() => fullAudioInputRef.current?.click()}
                          className="shrink-0 text-[11px] font-medium text-[var(--nb-blue)] hover:underline"
                        >
                          {customAudio.isBuiltIn ? 'Загрузить свой файл' : 'Заменить'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-center">
                    {onRestoreBuiltInAudio && (
                      <button
                        type="button"
                        disabled={isBusy || customAudioLoading}
                        onClick={onRestoreBuiltInAudio}
                        data-testid="studio-restore-builtin-audio-btn"
                        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--nb-green)] bg-[var(--nb-green-soft)] px-3 text-xs font-semibold text-[var(--nb-green)] transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {customAudioLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileAudio className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {customAudioLoading
                            ? 'Загрузка встроенной озвучки…'
                            : 'Вернуть встроенную озвучку курса (ч. 1 + ч. 2)'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || customAudioLoading}
                      onClick={() => fullAudioInputRef.current?.click()}
                      data-testid="studio-upload-audio-btn"
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] px-3 text-xs font-semibold text-[var(--nb-blue)] transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {customAudioLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {customAudioLoading
                          ? 'Декодирование аудио…'
                          : 'Загрузить свой аудиофайл (.mp3, .wav, .m4a)'}
                      </span>
                    </button>
                    <p className="text-[11px] leading-relaxed text-[var(--nb-muted)]">
                      Загрузите готовую озвучку всего курса (автоматически нарежется по
                      SRT) или отдельный клип для выбранного слайда. Без лимитов API.
                    </p>
                  </div>
                )}

                {/* Optional per-slide audio override when working with 1 slide */}
                {options.scope === 'current' && (
                  <div className="border-t border-[var(--nb-line)] pt-2.5">
                    {perSlideAudio[previewSlide.id] ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-[var(--nb-green)] font-medium">
                          Для этого слайда: {perSlideAudio[previewSlide.id].fileName} (
                          {formatTimecode(perSlideAudio[previewSlide.id].durationSec)})
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleClearPerSlideAudio(previewSlide.id)}
                          className="shrink-0 text-[11px] text-[var(--nb-red)] hover:underline"
                        >
                          Сбросить
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || perSlideLoading}
                        onClick={() => slideAudioInputRef.current?.click()}
                        className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-surface)] px-2.5 text-[11px] font-medium text-[var(--nb-ink)] hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] disabled:opacity-50"
                      >
                        <Music className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {perSlideLoading
                            ? 'Загрузка…'
                            : 'Или загрузить аудио только для этого слайда'}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {(customAudioError || perSlideError) && (
                  <p role="alert" className="text-xs text-[var(--nb-red)]">
                    {perSlideError || customAudioError}
                  </p>
                )}
              </div>
            )}

            {options.audioSource === 'tts' && (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--nb-muted)]">
                    Голос диктора (по умолчанию Максим · Fenrir)
                  </span>
                  <select
                    value={options.voiceName}
                    disabled={isBusy}
                    data-testid="studio-voice-select"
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
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[var(--nb-muted)]">
                    Модель синтеза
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
                  <span>Естественное дыхание и словарь произношения</span>
                </label>

                {/* Persistent disk-backed synthesis queue with resume */}
                <div className="rounded-xl border border-[var(--nb-line)] bg-[var(--nb-bg)] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--nb-ink)]">
                      Озвучено {cacheStatus.cachedCount} из {cacheStatus.totalSlides}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--nb-muted)] tabular-nums">
                      {Math.round(
                        (cacheStatus.cachedCount / cacheStatus.totalSlides) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--nb-grid)]">
                    <div
                      className="h-full bg-[var(--nb-green)] transition-all"
                      style={{
                        width: `${Math.round(
                          (cacheStatus.cachedCount / cacheStatus.totalSlides) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      isBusy ||
                      ttsConfigured === false ||
                      cacheStatus.cachedCount >= cacheStatus.totalSlides
                    }
                    onClick={handleSynthesizeCourseQueue}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--nb-line)] bg-[var(--nb-surface)] px-3 text-xs font-medium text-[var(--nb-ink)] transition-colors hover:border-[var(--nb-blue)] hover:text-[var(--nb-blue)] disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {cacheStatus.cachedCount >= cacheStatus.totalSlides
                        ? 'Весь курс озвучен и сохранён'
                        : cacheStatus.cachedCount > 0
                          ? `Продолжить озвучку (осталось ${cacheStatus.totalSlides - cacheStatus.cachedCount})`
                          : 'Заранее озвучить все 48 слайдов'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <hr className="border-[var(--nb-line)]" />

          {/* 3. Video Format & Frame Parameters */}
          <div className="space-y-3">
            <h2 className="font-['Golos_Text',sans-serif] text-sm font-semibold text-[var(--nb-ink)]">
              3. Формат и параметры кадра
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  setOptions((prev) => ({ ...prev, exportFormat: 'webm' }))
                }
                className={`h-9 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  options.exportFormat === 'webm'
                    ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                    : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)]'
                }`}
              >
                WebM (в браузере)
              </button>
              <button
                type="button"
                disabled={isBusy || !ffmpegAvailable}
                title={
                  ffmpegAvailable
                    ? 'Покадровая серверная сборка H.264 + AAC 192k через ffmpeg'
                    : 'ffmpeg недоступен на сервере'
                }
                onClick={() =>
                  setOptions((prev) => ({ ...prev, exportFormat: 'mp4' }))
                }
                className={`h-9 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-45 ${
                  options.exportFormat === 'mp4' && ffmpegAvailable
                    ? 'border-[var(--nb-blue)] bg-[var(--nb-blue-soft)] text-[var(--nb-blue)]'
                    : 'border-[var(--nb-line)] bg-[var(--nb-bg)] text-[var(--nb-ink)]'
                }`}
              >
                MP4 (H.264 + AAC)
              </button>
            </div>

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
                  { id: 'dark', label: 'Тёмная тетрадь' },
                  { id: 'light', label: 'Светлая тетрадь' },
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
                <span>Вшить субтитры в кадр</span>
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
