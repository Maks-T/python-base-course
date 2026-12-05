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
      return { configured: false, models: [], voices: [] };
    }
    return (await res.json()) as TtsStatus;
  } catch {
    return { configured: false, models: [], voices: [] };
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
  if (existing) return existing;

  const stylePreset =
    VOICE_STYLE_OPTIONS.find((s) => s.id === params.styleId) ??
    VOICE_STYLE_OPTIONS[0];

  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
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
  };

  clientAudioCache.set(key, clip);
  return clip;
}
