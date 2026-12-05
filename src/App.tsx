import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COURSE_SLIDES, COURSE_TOPICS } from './data/courseData';
import { Header, type AppView } from './components/Header';
import { OverviewView } from './components/OverviewView';
import { PlayerView } from './components/PlayerView';
import { RobotLabView } from './components/RobotLabView';
import { SubtitlesView } from './components/SubtitlesView';
import { VideoStudioView } from './components/VideoStudioView';
import {
  BUILT_IN_AUDIO_PARTS,
  BUILT_IN_SLIDE_AUDIO_RANGES,
  remapSegmentsToBuiltInAudio,
} from './data/builtInAudio';
import {
  findActiveCue,
  findSegmentIndexAtTime,
  groupCuesIntoSegments,
  parseSrt,
} from './utils/srt';
import { fetchTtsStatus, synthesizeSlideSpeech } from './utils/ttsClient';
import {
  concatWavClips,
  decodePcmWavToMonoFloat32,
  mixChannelsToMono,
} from './utils/wav';
import type {
  CustomAudioTrack,
  SlideSegment,
  SubtitleCue,
  VideoExportArtifact,
  VoiceName,
} from './types/course';

const SRT_ASSET_URL = '/assets/aistudio/Python_kurs_subtitry_9b6dba23.srt';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const initialView: AppView = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'studio') return 'studio';
    if (params.get('autostart') === '1') return 'player';
    return 'overview';
  }, []);

  const [activeView, setActiveView] = useState<AppView>(initialView);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readStorage<'light' | 'dark'>('py1-theme', 'light')
  );
  const [completedTopics, setCompletedTopics] = useState<Record<string, boolean>>(() =>
    readStorage<Record<string, boolean>>('py1-done-v2', {})
  );

  // Subtitles state loaded directly from the attached SRT asset
  const [rawCues, setRawCues] = useState<SubtitleCue[]>([]);
  const [rawSegments, setRawSegments] = useState<SlideSegment[]>([]);
  const [srtError, setSrtError] = useState<string | null>(null);

  // Playback state
  const [currentTimeSec, setCurrentTimeSec] = useState(0.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showCaptions, setShowCaptions] = useState(true);

  // Human-like TTS playback in PlayerView
  const [ttsConfigured, setTtsConfigured] = useState<boolean | null>(null);
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false);
  const [humanVoiceEnabled, setHumanVoiceEnabled] = useState(false);
  const [voiceName, setVoiceName] = useState<VoiceName>('Fenrir');
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);

  // Ready-made user-uploaded audio track shared between Player and Video Studio
  const [customAudio, setCustomAudio] = useState<CustomAudioTrack | null>(null);
  const [customAudioLoading, setCustomAudioLoading] = useState(false);
  const [customAudioError, setCustomAudioError] = useState<string | null>(null);
  const customAudioElRef = useRef<HTMLAudioElement | null>(null);
  const customAudioUrlRef = useRef<string | null>(null);

  // Persist last exported video across navigation tabs inside the app
  const [lastVideoArtifact, setLastVideoArtifact] =
    useState<VideoExportArtifact | null>(null);
  const lastVideoArtifactRef = useRef<VideoExportArtifact | null>(null);

  const handleVideoArtifactChange = useCallback(
    (next: VideoExportArtifact | null) => {
      const prev = lastVideoArtifactRef.current;
      if (prev && prev !== next) {
        if (
          prev.isBlobUrl &&
          prev.videoUrl &&
          prev.videoUrl !== next?.videoUrl
        ) {
          URL.revokeObjectURL(prev.videoUrl);
        }
        if (prev.wavUrl && prev.wavUrl !== next?.wavUrl) {
          URL.revokeObjectURL(prev.wavUrl);
        }
      }
      lastVideoArtifactRef.current = next;
      setLastVideoArtifact(next);
    },
    []
  );

  // Apply theme to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('py1-theme', JSON.stringify(theme));
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  // Persist completed topics
  useEffect(() => {
    try {
      localStorage.setItem('py1-done-v2', JSON.stringify(completedTopics));
    } catch {
      // ignore
    }
  }, [completedTopics]);

  const loadBuiltInCourseAudio = useCallback(async (signal?: AbortSignal) => {
    setCustomAudioError(null);
    setCustomAudioLoading(true);
    let tempUrl: string | null = null;
    try {
      const [res1, res2] = await Promise.all([
        fetch(BUILT_IN_AUDIO_PARTS.part1Url, { signal }),
        fetch(BUILT_IN_AUDIO_PARTS.part2Url, { signal }),
      ]);
      if (!res1.ok || !res2.ok) {
        throw new Error('Не удалось загрузить встроенную озвучку курса.');
      }
      const [buf1, buf2] = await Promise.all([
        res1.arrayBuffer(),
        res2.arrayBuffer(),
      ]);
      if (signal?.aborted) return;

      const mergedWav = concatWavClips(
        [new Uint8Array(buf1), new Uint8Array(buf2)],
        BUILT_IN_AUDIO_PARTS.gapBetweenPartsSec
      );
      const decoded = decodePcmWavToMonoFloat32(mergedWav);
      if (signal?.aborted) return;

      const wavCopy = new Uint8Array(mergedWav.byteLength);
      wavCopy.set(mergedWav);
      tempUrl = URL.createObjectURL(
        new Blob([wavCopy.buffer], { type: 'audio/wav' })
      );

      if (customAudioUrlRef.current) {
        URL.revokeObjectURL(customAudioUrlRef.current);
      }
      customAudioUrlRef.current = tempUrl;

      setHumanVoiceEnabled(false);
      setVoiceError(null);
      setCustomAudio({
        fileName: BUILT_IN_AUDIO_PARTS.displayName,
        objectUrl: tempUrl,
        durationSec: decoded.durationSec,
        sampleRate: decoded.sampleRate,
        monoSamples: decoded.monoSamples,
        isBuiltIn: true,
        slideRanges: BUILT_IN_SLIDE_AUDIO_RANGES,
      });
    } catch (err) {
      if (signal?.aborted) return;
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      setCustomAudioError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить встроенную озвучку курса.'
      );
    } finally {
      if (!signal?.aborted) {
        setCustomAudioLoading(false);
      }
    }
  }, []);

  // Load SRT file, built-in 2-part voiceover, and check TTS status on mount
  useEffect(() => {
    let cancelled = false;
    const audioAbort = new AbortController();

    fetch(SRT_ASSET_URL)
      .then((res) => {
        if (!res.ok) throw new Error('Не удалось загрузить файл субтитров.');
        return res.text();
      })
      .then((raw) => {
        if (cancelled) return;
        const parsedCues = parseSrt(raw);
        const parsedSegments = groupCuesIntoSegments(parsedCues);
        setRawCues(parsedCues);
        setRawSegments(parsedSegments);
      })
      .catch((err) => {
        if (cancelled) return;
        setSrtError(
          err instanceof Error ? err.message : 'Ошибка загрузки субтитров.'
        );
      });

    fetchTtsStatus().then((st) => {
      if (!cancelled) {
        setTtsConfigured(st.configured);
        setFfmpegAvailable(st.ffmpegAvailable);
      }
    });

    loadBuiltInCourseAudio(audioAbort.signal);

    return () => {
      cancelled = true;
      audioAbort.abort();
    };
  }, [loadBuiltInCourseAudio]);

  // Synchronize subtitle cues & slide timestamps to the built-in voiceover when active
  const { cues, segments, totalDurationSec } = useMemo(() => {
    if (customAudio?.slideRanges && rawSegments.length > 0) {
      return remapSegmentsToBuiltInAudio(
        rawSegments,
        COURSE_SLIDES,
        customAudio.slideRanges
      );
    }
    return {
      cues: rawCues,
      segments: rawSegments,
      totalDurationSec:
        rawCues.length > 0 ? rawCues[rawCues.length - 1].endSec : 892,
    };
  }, [customAudio?.slideRanges, rawCues, rawSegments]);

  const activeSlideIndex = useMemo(() => {
    const idx = findSegmentIndexAtTime(segments, currentTimeSec);
    return Math.max(0, Math.min(COURSE_SLIDES.length - 1, idx));
  }, [segments, currentTimeSec]);

  const activeCue = useMemo(
    () => findActiveCue(cues, currentTimeSec),
    [cues, currentTimeSec]
  );

  // Mark topic complete when reaching its last slide
  useEffect(() => {
    const slide = COURSE_SLIDES[activeSlideIndex];
    if (!slide || slide.topicNumber < 1 || slide.topicNumber > 10) return;
    if (
      slide.slideIndexInTopic === slide.totalSlidesInTopic &&
      !completedTopics[slide.topicId]
    ) {
      setCompletedTopics((prev) => ({ ...prev, [slide.topicId]: true }));
    }
  }, [activeSlideIndex, completedTopics]);

  const handleUploadCustomAudio = useCallback(async (file: File) => {
    setCustomAudioError(null);
    if (file.size > 250 * 1024 * 1024) {
      setCustomAudioError('Файл слишком большой (максимум 250 МБ).');
      return;
    }

    setCustomAudioLoading(true);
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
      if (customAudioUrlRef.current) {
        URL.revokeObjectURL(customAudioUrlRef.current);
      }
      customAudioUrlRef.current = tempUrl;

      setHumanVoiceEnabled(false);
      setVoiceError(null);
      setCustomAudio({
        fileName: file.name,
        objectUrl: tempUrl,
        durationSec: decoded.duration,
        sampleRate: decoded.sampleRate,
        monoSamples,
      });
    } catch {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      setCustomAudioError(
        'Не удалось декодировать аудиофайл. Используйте MP3, WAV, M4A, OGG или WebM.'
      );
    } finally {
      setCustomAudioLoading(false);
    }
  }, []);

  const handleClearCustomAudio = useCallback(() => {
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
      customAudioElRef.current = null;
    }
    if (customAudioUrlRef.current) {
      URL.revokeObjectURL(customAudioUrlRef.current);
      customAudioUrlRef.current = null;
    }
    setCustomAudio(null);
    setCustomAudioError(null);
    setIsPlaying(false);
  }, []);

  // Revoke uploaded audio object URL on unmount
  useEffect(() => {
    return () => {
      if (customAudioElRef.current) {
        customAudioElRef.current.pause();
        customAudioElRef.current = null;
      }
      if (customAudioUrlRef.current) {
        URL.revokeObjectURL(customAudioUrlRef.current);
        customAudioUrlRef.current = null;
      }
      const prevArt = lastVideoArtifactRef.current;
      if (prevArt) {
        if (prevArt.isBlobUrl && prevArt.videoUrl) {
          URL.revokeObjectURL(prevArt.videoUrl);
        }
        if (prevArt.wavUrl) {
          URL.revokeObjectURL(prevArt.wavUrl);
        }
      }
    };
  }, []);

  // Bind HTMLAudioElement when customAudio changes
  useEffect(() => {
    if (customAudioElRef.current) {
      customAudioElRef.current.pause();
      customAudioElRef.current = null;
    }
    if (!customAudio) return;
    const el = new Audio(customAudio.objectUrl);
    el.preload = 'auto';
    el.playbackRate = playbackRate;
    customAudioElRef.current = el;
    return () => {
      el.pause();
    };
  }, [customAudio]);

  // Keep custom audio playback rate in sync
  useEffect(() => {
    if (customAudioElRef.current) {
      customAudioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Synchronized playback driven by user's ready-made audio track
  useEffect(() => {
    const el = customAudioElRef.current;
    if (!customAudio || !el) return;

    if (!isPlaying || activeView !== 'player') {
      el.pause();
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const targetTime = Math.max(
      0,
      Math.min(currentTimeSec, Math.max(0, customAudio.durationSec - 0.05))
    );
    if (Math.abs(el.currentTime - targetTime) > 0.35) {
      el.currentTime = targetTime;
    }
    el.playbackRate = playbackRate;

    const syncLoop = () => {
      if (cancelled || el.paused) return;
      setCurrentTimeSec(el.currentTime);
      rafId = window.requestAnimationFrame(syncLoop);
    };

    el.onended = () => {
      if (!cancelled) setIsPlaying(false);
    };

    el.play()
      .then(() => {
        if (!cancelled) {
          rafId = window.requestAnimationFrame(syncLoop);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsPlaying(false);
          setCustomAudioError('Браузер заблокировал автовоспроизведение. Нажмите «Воспроизвести» ещё раз.');
        }
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      el.pause();
    };
  }, [isPlaying, activeView, customAudio, playbackRate]);

  // Timer-based synchronized playback when human voice and custom audio are both OFF
  useEffect(() => {
    if (!isPlaying || humanVoiceEnabled || customAudio) return;
    let lastTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dtSec = ((now - lastTs) / 1000) * playbackRate;
      lastTs = now;
      setCurrentTimeSec((prev) => {
        const next = prev + dtSec;
        if (next >= totalDurationSec) {
          setIsPlaying(false);
          return totalDurationSec;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, humanVoiceEnabled, customAudio, playbackRate, totalDurationSec]);

  // Real human-like Gemini 3.8 TTS audio playback synced to slide & subtitles when humanVoiceEnabled is ON
  useEffect(() => {
    voiceAbortRef.current?.abort();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }

    if (!isPlaying || !humanVoiceEnabled || customAudio || activeView !== 'player') {
      setVoiceLoading(false);
      return;
    }

    const slide = COURSE_SLIDES[activeSlideIndex];
    const seg = segments[activeSlideIndex];
    if (!slide || !seg) return;

    const controller = new AbortController();
    voiceAbortRef.current = controller;
    let cancelled = false;
    let rafId = 0;

    const startSlideAudio = async () => {
      setVoiceError(null);
      setVoiceLoading(true);
      try {
        const clip = await synthesizeSlideSpeech({
          slideId: slide.id,
          text: seg.fullText,
          voiceName,
          styleId: 'educator',
          model: 'gemini-3.8-flash-tts',
          includeNaturalBreaths: true,
          signal: controller.signal,
        });

        if (cancelled) return;
        setVoiceLoading(false);

        // Prefetch the next slide in the background for seamless transitions
        const nextSlide = COURSE_SLIDES[activeSlideIndex + 1];
        const nextSeg = segments[activeSlideIndex + 1];
        if (nextSlide && nextSeg) {
          synthesizeSlideSpeech({
            slideId: nextSlide.id,
            text: nextSeg.fullText,
            voiceName,
            styleId: 'educator',
            model: 'gemini-3.8-flash-tts',
            includeNaturalBreaths: true,
          }).catch(() => {});
        }

        const audio = new Audio(`data:audio/wav;base64,${clip.audioBase64}`);
        audio.playbackRate = playbackRate;
        audioElRef.current = audio;

        const segSpan = Math.max(0.2, seg.endSec - seg.startSec);

        const syncSubtitles = () => {
          if (cancelled || audio.paused) return;
          const dur =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration
              : clip.durationSec;
          const ratio = Math.max(0, Math.min(1, audio.currentTime / dur));
          setCurrentTimeSec(seg.startSec + ratio * segSpan);
          rafId = window.requestAnimationFrame(syncSubtitles);
        };

        audio.onended = () => {
          if (cancelled) return;
          if (activeSlideIndex < COURSE_SLIDES.length - 1) {
            const nextStart = segments[activeSlideIndex + 1]?.startSec;
            if (typeof nextStart === 'number') {
              setCurrentTimeSec(nextStart + 0.05);
            }
          } else {
            setIsPlaying(false);
          }
        };

        await audio.play();
        rafId = window.requestAnimationFrame(syncSubtitles);
      } catch (err) {
        if (cancelled) return;
        setVoiceLoading(false);
        setHumanVoiceEnabled(false);
        setIsPlaying(false);
        setVoiceError(
          err instanceof Error
            ? err.message
            : 'Не удалось озвучить слайд живым голосом.'
        );
      }
    };

    startSlideAudio();

    return () => {
      cancelled = true;
      controller.abort();
      window.cancelAnimationFrame(rafId);
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current = null;
      }
    };
  }, [
    isPlaying,
    humanVoiceEnabled,
    customAudio,
    activeSlideIndex,
    activeView,
    voiceName,
    segments,
    playbackRate,
  ]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      setCurrentTimeSec(timeSec);
      if (customAudio && customAudioElRef.current) {
        customAudioElRef.current.currentTime = Math.max(
          0,
          Math.min(timeSec, Math.max(0, customAudio.durationSec - 0.05))
        );
      }
    },
    [customAudio]
  );

  const handleSelectSlide = useCallback(
    (slideIndex: number) => {
      const clamped = Math.max(0, Math.min(COURSE_SLIDES.length - 1, slideIndex));
      const seg = segments[clamped];
      if (seg) {
        handleSeek(seg.startSec + 0.05);
      }
    },
    [segments, handleSeek]
  );

  // Keyboard shortcuts in Player view
  useEffect(() => {
    if (activeView !== 'player') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSelectSlide(activeSlideIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSelectSlide(activeSlideIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key.toLowerCase() === 'c') {
        setShowCaptions((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, activeSlideIndex, handleSelectSlide]);

  const handleNavigate = (view: AppView) => {
    if (view !== 'player') {
      setIsPlaying(false);
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleStartPlayback = (slideIndex = 0) => {
    handleSelectSlide(slideIndex);
    setActiveView('player');
    setIsPlaying(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenTopic = (topicId: string) => {
    const topic = COURSE_TOPICS.find((t) => t.id === topicId);
    if (!topic) return;
    const slideIdx = COURSE_SLIDES.findIndex((s) => s.id === topic.slideIds[0]);
    if (slideIdx >= 0) {
      handleSelectSlide(slideIdx);
    }
    setIsPlaying(false);
    setActiveView('player');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleJumpToMoment = (timeSec: number) => {
    handleSeek(timeSec);
    setActiveView('player');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenSlideById = (slideId: string) => {
    const idx = COURSE_SLIDES.findIndex((s) => s.id === slideId);
    if (idx >= 0) handleSelectSlide(idx);
    setActiveView('player');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen bg-[var(--nb-bg)] text-[var(--nb-ink)]">
      <Header activeView={activeView} onNavigate={handleNavigate} />

      {srtError && (
        <div
          role="alert"
          className="mx-auto mt-4 max-w-7xl px-4 sm:px-6"
        >
          <div className="rounded-xl border border-[var(--nb-red-line)] bg-[var(--nb-red-soft)] px-4 py-3 text-sm text-[var(--nb-red)]">
            {srtError}
          </div>
        </div>
      )}

      <main>
        {activeView === 'overview' && (
          <OverviewView
            segments={segments}
            completedTopics={completedTopics}
            theme={theme}
            onToggleTheme={() =>
              setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
            }
            onStartPlayback={handleStartPlayback}
            onOpenTopic={handleOpenTopic}
            onOpenStudio={() => handleNavigate('studio')}
          />
        )}

        {activeView === 'player' && (
          <PlayerView
            cues={cues}
            segments={segments}
            currentTimeSec={currentTimeSec}
            totalDurationSec={totalDurationSec}
            activeSlideIndex={activeSlideIndex}
            activeCue={activeCue}
            isPlaying={isPlaying}
            playbackRate={playbackRate}
            showCaptions={showCaptions}
            humanVoiceEnabled={humanVoiceEnabled}
            voiceLoading={voiceLoading}
            voiceError={voiceError}
            voiceName={voiceName}
            customAudio={customAudio}
            customAudioLoading={customAudioLoading}
            customAudioError={customAudioError}
            theme={theme}
            completedTopics={completedTopics}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSeek={handleSeek}
            onSelectSlide={handleSelectSlide}
            onSetPlaybackRate={setPlaybackRate}
            onToggleCaptions={() => setShowCaptions((c) => !c)}
            onToggleHumanVoice={() => {
              setVoiceError(null);
              if (customAudio) {
                handleClearCustomAudio();
              }
              setHumanVoiceEnabled((v) => !v);
            }}
            onChangeVoiceName={setVoiceName}
            onUploadCustomAudio={handleUploadCustomAudio}
            onClearCustomAudio={handleClearCustomAudio}
            onRestoreBuiltInAudio={() => loadBuiltInCourseAudio()}
            onToggleTheme={() =>
              setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
            }
            onOpenStudioForCurrent={() => handleNavigate('studio')}
          />
        )}

        {activeView === 'studio' && (
          <VideoStudioView
            segments={segments}
            currentSlideIndex={activeSlideIndex}
            defaultTheme={theme}
            ttsConfigured={ttsConfigured}
            ffmpegAvailable={ffmpegAvailable}
            voiceName={voiceName}
            onChangeVoiceName={setVoiceName}
            customAudio={customAudio}
            customAudioLoading={customAudioLoading}
            customAudioError={customAudioError}
            onUploadCustomAudio={handleUploadCustomAudio}
            onClearCustomAudio={handleClearCustomAudio}
            onRestoreBuiltInAudio={() => loadBuiltInCourseAudio()}
            artifact={lastVideoArtifact}
            onArtifactChange={handleVideoArtifactChange}
          />
        )}

        {activeView === 'subtitles' && (
          <SubtitlesView
            segments={segments}
            onJumpToMoment={handleJumpToMoment}
          />
        )}

        {activeView === 'robot' && (
          <RobotLabView onOpenSlideById={handleOpenSlideById} />
        )}
      </main>
    </div>
  );
}
