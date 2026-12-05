import { VOICE_STYLE_OPTIONS } from '../data/voiceOptions';
import type {
  GeneratedAudioClip,
  TtsModel,
  VoiceName,
  VoiceStyleId,
} from '../types/course';

export interface TtsStatus {
  configured: boolean;
  models: string[];
  voices: string[];
  ffmpegAvailable: boolean;
}

export interface TtsCacheStatus {
  cachedSlideIds: string[];
  cachedCount: number;
  totalSlides: number;
  durations: Record<string, number>;
}

export interface RequestTtsParams {
  slideId: string;
  text: string;
  voiceName: VoiceName;
  styleId: VoiceStyleId;
  model: TtsModel;
  includeNaturalBreaths: boolean;
  signal?: AbortSignal;
}

const clientAudioCache = new Map<string, GeneratedAudioClip>();

export function buildClipCacheKey(
  slideId: string,
  voiceName: VoiceName,
  styleId: VoiceStyleId,
  model: TtsModel,
  includeNaturalBreaths: boolean
): string {
  return `${slideId}|${voiceName}|${styleId}|${model}|${includeNaturalBreaths}`;
}

export function getCachedClip(
  slideId: string,
  voiceName: VoiceName,
  styleId: VoiceStyleId,
  model: TtsModel,
  includeNaturalBreaths: boolean
): GeneratedAudioClip | undefined {
  return clientAudioCache.get(
    buildClipCacheKey(
      slideId,
      voiceName,
      styleId,
      model,
      includeNaturalBreaths
    )
  );
}

export async function fetchTtsStatus(): Promise<TtsStatus> {
  try {
    const res = await fetch('/api/tts/status');
    if (!res.ok) {
      return { configured: false, models: [], voices: [], ffmpegAvailable: false };
    }
    const data = (await res.json()) as Partial<TtsStatus>;
    return {
      configured: Boolean(data.configured),
      models: Array.isArray(data.models) ? data.models : [],
      voices: Array.isArray(data.voices) ? data.voices : [],
      ffmpegAvailable: Boolean(data.ffmpegAvailable),
    };
  } catch {
    return { configured: false, models: [], voices: [], ffmpegAvailable: false };
  }
}

export async function fetchTtsCacheStatus(params: {
  voiceName: VoiceName;
  styleId: VoiceStyleId;
  model: TtsModel;
  includeNaturalBreaths: boolean;
}): Promise<TtsCacheStatus> {
  try {
    const stylePreset =
      VOICE_STYLE_OPTIONS.find((s) => s.id === params.styleId) ??
      VOICE_STYLE_OPTIONS[0];
    const query = new URLSearchParams({
      voiceName: params.voiceName,
      model: params.model,
      style: stylePreset.prompt,
      includeNaturalBreaths: String(params.includeNaturalBreaths),
    });
    const res = await fetch(`/api/tts/cache?${query.toString()}`);
    if (!res.ok) {
      return { cachedSlideIds: [], cachedCount: 0, totalSlides: 48, durations: {} };
    }
    return (await res.json()) as TtsCacheStatus;
  } catch {
    return { cachedSlideIds: [], cachedCount: 0, totalSlides: 48, durations: {} };
  }
}

export async function synthesizeSlideSpeech(
  params: RequestTtsParams
): Promise<GeneratedAudioClip> {
  const key = buildClipCacheKey(
    params.slideId,
    params.voiceName,
    params.styleId,
    params.model,
    params.includeNaturalBreaths
  );
  const existing = clientAudioCache.get(key);
  if (existing) return { ...existing, cached: true };

  const stylePreset =
    VOICE_STYLE_OPTIONS.find((s) => s.id === params.styleId) ??
    VOICE_STYLE_OPTIONS[0];

  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      slideId: params.slideId,
      text: params.text,
      voiceName: params.voiceName,
      model: params.model,
      style: stylePreset.prompt,
      includeNaturalBreaths: params.includeNaturalBreaths,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    audioBase64?: string;
    durationSec?: number;
    cached?: boolean;
    error?: string;
  };

  if (!response.ok || !payload.audioBase64) {
    throw new Error(
      payload.error ||
        `Не удалось сгенерировать голос (код ${response.status}).`
    );
  }

  const clip: GeneratedAudioClip = {
    slideId: params.slideId,
    voiceName: params.voiceName,
    model: params.model,
    styleId: params.styleId,
    audioBase64: payload.audioBase64,
    durationSec: payload.durationSec ?? 5,
    cached: Boolean(payload.cached),
  };

  clientAudioCache.set(key, clip);
  return clip;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}
