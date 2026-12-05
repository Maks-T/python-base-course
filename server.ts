import 'dotenv/config';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { applyPronunciationDictionary } from './src/utils/pronunciation.ts';
import { inspectWav } from './src/utils/wav.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const TTS_CACHE_DIR = path.resolve(__dirname, '.tts-cache');
const TTS_INDEX_PATH = path.resolve(TTS_CACHE_DIR, 'index.json');
const MP4_JOBS_DIR = path.resolve(__dirname, '.mp4-jobs');
const EXPORTS_DIR = path.resolve(__dirname, '.video-exports');
const EXPORTS_INDEX_PATH = path.resolve(EXPORTS_DIR, 'index.json');
const DICTIONARY_VERSION = 'v1';

fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
fs.mkdirSync(MP4_JOBS_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });

// Check once at startup whether ffmpeg with libx264 is available
const FFMPEG_AVAILABLE = (() => {
  try {
    const check = spawnSync('ffmpeg', ['-encoders'], {
      shell: false,
      encoding: 'utf8',
      timeout: 4000,
    });
    if (check.status !== 0) return false;
    const out = `${check.stdout ?? ''}${check.stderr ?? ''}`;
    return out.includes('libx264') && out.includes('aac');
  } catch {
    return false;
  }
})();

// Dedicated module-scope TTS client using v1beta as required by Gemini 3.8 TTS
// (SDK >= 3.0 defaults to v1 which rejects speechMetadata/speechConfig).
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Charon', 'Puck', 'Kore', 'Fenrir', 'Zephyr']);
const ALLOWED_MODELS = new Set([
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
]);

interface DiskCacheMeta {
  hash: string;
  slideId?: string;
  voiceName: string;
  model: string;
  styleHash: string;
  includeNaturalBreaths: boolean;
  durationSec: number;
  createdAt: number;
}

interface CacheIndexFile {
  entries: Record<string, DiskCacheMeta>;
}

function safeResolveWithin(baseDir: string, ...segments: string[]): string {
  const resolved = path.resolve(baseDir, ...segments);
  const prefix = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  if (resolved !== baseDir && !resolved.startsWith(prefix)) {
    throw new Error('Недопустимый путь файла.');
  }
  return resolved;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function loadCacheIndex(): CacheIndexFile {
  try {
    if (fs.existsSync(TTS_INDEX_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TTS_INDEX_PATH, 'utf8')) as CacheIndexFile;
      if (parsed && typeof parsed.entries === 'object' && parsed.entries !== null) {
        return parsed;
      }
    }
  } catch {
    // start with empty index if corrupted
  }
  return { entries: {} };
}

function saveCacheIndex(index: CacheIndexFile): void {
  const tmpPath = safeResolveWithin(TTS_CACHE_DIR, `index.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(index, null, 2), 'utf8');
  fs.renameSync(tmpPath, TTS_INDEX_PATH);
}

const cacheIndex: CacheIndexFile = loadCacheIndex();

function readDiskCachedWav(hash: string): { audioBase64: string; durationSec: number } | null {
  const meta = cacheIndex.entries[hash];
  if (!meta) return null;
  if (!/^[a-f0-9]{64}$/.test(hash)) return null;
  const wavPath = safeResolveWithin(TTS_CACHE_DIR, `${hash}.wav`);
  if (!fs.existsSync(wavPath)) {
    delete cacheIndex.entries[hash];
    saveCacheIndex(cacheIndex);
    return null;
  }
  const buf = fs.readFileSync(wavPath);
  return {
    audioBase64: buf.toString('base64'),
    durationSec: meta.durationSec,
  };
}

function writeDiskCachedWav(
  hash: string,
  wavBytes: Uint8Array,
  meta: DiskCacheMeta
): void {
  if (!/^[a-f0-9]{64}$/.test(hash)) return;
  const wavPath = safeResolveWithin(TTS_CACHE_DIR, `${hash}.wav`);
  fs.writeFileSync(wavPath, Buffer.from(wavBytes));
  cacheIndex.entries[hash] = meta;
  saveCacheIndex(cacheIndex);
}

/**
 * Adds subtle natural human breath markers on long pauses for gemini-3.8-flash-tts
 * so multi-sentence narration sounds like a real person speaking in a studio.
 */
function enhanceNarrationForHumanFlow(
  text: string,
  model: string,
  includeNaturalBreaths: boolean
): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!includeNaturalBreaths || model !== 'gemini-3.8-flash-tts') {
    return cleaned;
  }
  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  if (sentences.length < 3) return cleaned;
  const mid = Math.floor(sentences.length / 2);
  return sentences
    .map((sentence, idx) => (idx === mid ? `<breath> ${sentence}` : sentence))
    .join(' ');
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Запрос отменён клиентом.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Запрос отменён клиентом.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// Strict single-flight server queue so concurrent TTS requests never burst against 429 limits
let ttsSerialChain: Promise<void> = Promise.resolve();
let lastExternalTtsCallAt = 0;
const MIN_GAP_BETWEEN_CALLS_MS = 1100;

async function withSerialTtsLock<T>(
  fn: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  let release!: () => void;
  const prev = ttsSerialChain;
  ttsSerialChain = new Promise<void>((r) => {
    release = r;
  });

  await prev;
  try {
    if (signal?.aborted) {
      throw new Error('Запрос отменён клиентом.');
    }
    const sinceLast = Date.now() - lastExternalTtsCallAt;
    if (lastExternalTtsCallAt > 0 && sinceLast < MIN_GAP_BETWEEN_CALLS_MS) {
      await sleepAbortable(MIN_GAP_BETWEEN_CALLS_MS - sinceLast, signal);
    }
    const result = await fn();
    lastExternalTtsCallAt = Date.now();
    return result;
  } finally {
    release();
  }
}

/**
 * Calls Gemini 3.8 TTS with exponential backoff up to 60s on HTTP 429 / RESOURCE_EXHAUSTED,
 * retrying up to 12 times instead of giving up after 3 attempts.
 */
async function generateSpeechWithBackoff(params: {
  model: string;
  text: string;
  voiceName: string;
  style: string;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; retries: number; usedModel: string }> {
  let lastError: unknown;
  let activeModel = params.model;
  const maxAttempts = 12;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (params.signal?.aborted) {
      throw new Error('Запрос отменён клиентом.');
    }

    try {
      const response = await ttsAi.models.generateContent({
        model: activeModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: {
                  style: params.style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: params.voiceName,
              },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('Модель синтеза речи не вернула аудиоданные.');
      }
      return { audioBase64: base64Audio, retries: attempt, usedModel: activeModel };
    } catch (err) {
      lastError = err;
      const rawMessage = err instanceof Error ? err.message : '';
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const isDailyFreeQuota =
        status === 429 &&
        (rawMessage.includes('free_tier_requests') ||
          rawMessage.includes('GenerateRequestsPerDay'));

      // If flagship TTS hits its daily free-tier quota (e.g. 10/day), switch immediately to flash-lite-tts
      if (isDailyFreeQuota && activeModel === 'gemini-3.8-flash-tts') {
        console.warn(
          '[TTS] Daily free-tier quota reached for gemini-3.8-flash-tts; falling back to gemini-3.8-flash-lite-tts.'
        );
        activeModel = 'gemini-3.8-flash-lite-tts';
        continue;
      }

      if (isDailyFreeQuota) {
        throw err;
      }

      const isRateLimit =
        status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED');
      const isTransient = status >= 500 || status === 0;

      if ((!isRateLimit && !isTransient) || attempt === maxAttempts - 1) {
        throw err;
      }

      // Growing backoff up to 60 seconds (2s, 4s, 8s, 16s, 32s, 60s, 60s...)
      const delayMs = isRateLimit
        ? Math.min(60_000, 2000 * Math.pow(2, attempt))
        : Math.min(15_000, 1000 * Math.pow(2, attempt));

      console.warn(
        `[TTS] ${isRateLimit ? '429 rate limit' : 'transient error'} on attempt ${attempt + 1}/${maxAttempts}; waiting ${Math.round(delayMs / 1000)}s before retry.`
      );
      await sleepAbortable(delayMs, params.signal);
    }
  }

  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error ? err.message : 'Неизвестная ошибка синтеза речи';
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: number }).status)
      : 500;

  if (
    status === 403 ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message:
        'Не удалось авторизоваться в сервисе озвучки. Проверьте ключ API в Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Лимит запросов на синтез речи (429) сохраняется даже после ожидания до 60 сек. Нажмите «Продолжить озвучку» чуть позже — уже готовые слайды сохранены на диске.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

// Cleanup old MP4 job directories (> 60 minutes)
function cleanupOldMp4Jobs(): void {
  try {
    const now = Date.now();
    const entries = fs.readdirSync(MP4_JOBS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dirPath = safeResolveWithin(MP4_JOBS_DIR, entry.name);
      const stat = fs.statSync(dirPath);
      if (now - stat.mtimeMs > 60 * 60 * 1000) {
        fs.rmSync(dirPath, { recursive: true, force: true });
      }
    }
  } catch {
    // ignore cleanup errors
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StoredVideoExportMeta {
  id: string;
  fileName: string;
  format: 'webm' | 'mp4';
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  slideCount: number;
  createdAt: number;
}

function loadExportsIndex(): StoredVideoExportMeta[] {
  try {
    if (fs.existsSync(EXPORTS_INDEX_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(EXPORTS_INDEX_PATH, 'utf8')
      ) as StoredVideoExportMeta[];
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => {
          if (!item || !UUID_REGEX.test(item.id)) return false;
          const filePath = safeResolveWithin(
            EXPORTS_DIR,
            `${item.id}.${item.format}`
          );
          return fs.existsSync(filePath);
        });
      }
    }
  } catch {
    // ignore corrupted index
  }
  return [];
}

function saveExportsIndex(items: StoredVideoExportMeta[]): void {
  const tmpPath = safeResolveWithin(
    EXPORTS_DIR,
    `index.${process.pid}.tmp`
  );
  fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmpPath, EXPORTS_INDEX_PATH);
}

function formatStoredExport(item: StoredVideoExportMeta) {
  return {
    ...item,
    downloadUrl: `/api/exports/${item.id}/download`,
    previewUrl: `/api/exports/${item.id}/stream`,
  };
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, {
      shell: false,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 4000) {
        stderr = stderr.slice(-4000);
      }
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg завершился с кодом ${code}: ${stderr.slice(-400)}`));
      }
    });
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use('/api/mp4', express.json({ limit: '50mb' }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/tts/status', (_req, res) => {
    res.json({
      configured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      models: Array.from(ALLOWED_MODELS),
      voices: Array.from(ALLOWED_VOICES),
      ffmpegAvailable: FFMPEG_AVAILABLE,
    });
  });

  // Returns which slideIds are already persisted on disk for the selected voice/model/style
  app.get('/api/tts/cache', (req, res) => {
    const voiceName =
      typeof req.query.voiceName === 'string' ? req.query.voiceName : 'Fenrir';
    const model =
      typeof req.query.model === 'string'
        ? req.query.model
        : 'gemini-3.8-flash-tts';
    const style = typeof req.query.style === 'string' ? req.query.style : '';
    const includeNaturalBreaths = req.query.includeNaturalBreaths !== 'false';
    const styleHash = style ? sha256Hex(style.trim().slice(0, 600)) : '';

    const cachedSlideIds: string[] = [];
    const durations: Record<string, number> = {};

    for (const [hash, meta] of Object.entries(cacheIndex.entries)) {
      if (!meta.slideId) continue;
      if (meta.voiceName !== voiceName || meta.model !== model) continue;
      if (meta.includeNaturalBreaths !== includeNaturalBreaths) continue;
      if (styleHash && meta.styleHash !== styleHash) continue;

      const wavPath = safeResolveWithin(TTS_CACHE_DIR, `${hash}.wav`);
      if (fs.existsSync(wavPath)) {
        if (!cachedSlideIds.includes(meta.slideId)) {
          cachedSlideIds.push(meta.slideId);
        }
        durations[meta.slideId] = meta.durationSec;
      }
    }

    res.json({
      cachedSlideIds,
      cachedCount: cachedSlideIds.length,
      totalSlides: 48,
      durations,
    });
  });

  app.post('/api/tts', async (req, res) => {
    const abortCtrl = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortCtrl.abort();
      }
    });

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        res.status(503).json({
          error:
            'Серверная озвучка не настроена: добавьте GEMINI_API_KEY в Settings > Secrets.',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      const slideId =
        typeof body.slideId === 'string' && /^[a-z0-9_-]{1,40}$/i.test(body.slideId)
          ? body.slideId
          : undefined;
      const voiceName =
        typeof body.voiceName === 'string' ? body.voiceName : 'Fenrir';
      const model =
        typeof body.model === 'string'
          ? body.model
          : 'gemini-3.8-flash-tts';
      const style =
        typeof body.style === 'string' && body.style.trim().length > 0
          ? body.style.trim().slice(0, 600)
          : 'Естественный, живой и тёплый голос русскоязычного преподавателя. Живые интонации, естественное дыхание и паузы.';
      const includeNaturalBreaths = Boolean(body.includeNaturalBreaths);

      if (!rawText || rawText.length > 2500) {
        res.status(400).json({
          error: 'Текст для озвучки должен содержать от 1 до 2500 символов.',
        });
        return;
      }
      if (!ALLOWED_VOICES.has(voiceName)) {
        res.status(400).json({ error: 'Выбран неподдерживаемый голос.' });
        return;
      }
      if (!ALLOWED_MODELS.has(model)) {
        res.status(400).json({ error: 'Выбрана неподдерживаемая модель TTS.' });
        return;
      }

      // Apply Russian phonetic dictionary ONLY to TTS input; SRT & UI captions stay untouched
      const phoneticText = applyPronunciationDictionary(rawText);
      const preparedText = enhanceNarrationForHumanFlow(
        phoneticText,
        model,
        includeNaturalBreaths
      );
      const styleHash = sha256Hex(style);
      const cacheHash = sha256Hex(
        `${DICTIONARY_VERSION}|${model}|${voiceName}|${includeNaturalBreaths}|${styleHash}|${preparedText}`
      );

      const diskHit = readDiskCachedWav(cacheHash);
      if (diskHit) {
        // Ensure slideId metadata is linked if it was previously cached without slideId
        if (slideId && !cacheIndex.entries[cacheHash]?.slideId) {
          cacheIndex.entries[cacheHash].slideId = slideId;
          saveCacheIndex(cacheIndex);
        }
        res.json({
          audioBase64: diskHit.audioBase64,
          mimeType: 'audio/wav',
          durationSec: diskHit.durationSec,
          cached: true,
        });
        return;
      }

      // Strictly serialized external TTS call with inter-request gap and 429 exponential backoff up to 60s
      const { audioBase64, retries } = await withSerialTtsLock(
        () =>
          generateSpeechWithBackoff({
            model,
            text: preparedText,
            voiceName,
            style,
            signal: abortCtrl.signal,
          }),
        abortCtrl.signal
      );

      const wavBytes = new Uint8Array(Buffer.from(audioBase64, 'base64'));
      const meta = inspectWav(wavBytes);

      writeDiskCachedWav(cacheHash, wavBytes, {
        hash: cacheHash,
        slideId,
        voiceName,
        model,
        styleHash,
        includeNaturalBreaths,
        durationSec: meta.durationSec,
        createdAt: Date.now(),
      });

      res.json({
        audioBase64,
        mimeType: 'audio/wav',
        durationSec: meta.durationSec,
        cached: false,
        retries,
      });
    } catch (err) {
      if (abortCtrl.signal.aborted) {
        return;
      }
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // --- Optional Server-Side Frame-by-Frame MP4 Assembly (H.264 + AAC 192k) ---
  app.post('/api/mp4/start', (req, res) => {
    if (!FFMPEG_AVAILABLE) {
      res.status(501).json({
        error: 'Сборка MP4 недоступна: на сервере не найден ffmpeg с libx264 и aac.',
      });
      return;
    }
    cleanupOldMp4Jobs();
    const jobId = crypto.randomUUID();
    const jobDir = safeResolveWithin(MP4_JOBS_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    res.json({ jobId });
  });

  app.post('/api/mp4/:jobId/frames', (req, res) => {
    try {
      const { jobId } = req.params;
      if (!UUID_REGEX.test(jobId)) {
        res.status(400).json({ error: 'Некорректный идентификатор задачи.' });
        return;
      }
      const jobDir = safeResolveWithin(MP4_JOBS_DIR, jobId);
      if (!fs.existsSync(jobDir)) {
        res.status(404).json({ error: 'Задача сборки не найдена.' });
        return;
      }

      const body = req.body as { startIndex?: unknown; frames?: unknown };
      const startIndex = Number(body.startIndex);
      const frames = Array.isArray(body.frames) ? body.frames : [];
      if (
        !Number.isInteger(startIndex) ||
        startIndex < 0 ||
        startIndex > 200_000 ||
        frames.length === 0 ||
        frames.length > 120
      ) {
        res.status(400).json({ error: 'Некорректный пакет кадров.' });
        return;
      }

      for (let i = 0; i < frames.length; i++) {
        const raw = frames[i];
        if (typeof raw !== 'string') {
          res.status(400).json({ error: 'Кадр должен быть строкой base64.' });
          return;
        }
        const commaIdx = raw.indexOf(',');
        const b64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
        const frameNum = String(startIndex + i + 1).padStart(6, '0');
        const framePath = safeResolveWithin(jobDir, `frame_${frameNum}.jpg`);
        fs.writeFileSync(framePath, Buffer.from(b64, 'base64'));
      }

      res.json({ written: frames.length });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Ошибка записи кадров.',
      });
    }
  });

  app.post('/api/mp4/:jobId/finalize', async (req, res) => {
    try {
      if (!FFMPEG_AVAILABLE) {
        res.status(501).json({ error: 'ffmpeg недоступен.' });
        return;
      }
      const { jobId } = req.params;
      if (!UUID_REGEX.test(jobId)) {
        res.status(400).json({ error: 'Некорректный идентификатор задачи.' });
        return;
      }
      const jobDir = safeResolveWithin(MP4_JOBS_DIR, jobId);
      if (!fs.existsSync(jobDir)) {
        res.status(404).json({ error: 'Задача сборки не найдена.' });
        return;
      }

      const body = req.body as { fps?: unknown; audioBase64?: unknown };
      const fps = Math.max(10, Math.min(60, Math.round(Number(body.fps) || 30)));
      const audioBase64 =
        typeof body.audioBase64 === 'string' && body.audioBase64.length > 0
          ? body.audioBase64
          : null;

      const framePattern = safeResolveWithin(jobDir, 'frame_%06d.jpg');
      const outputMp4 = safeResolveWithin(jobDir, 'output.mp4');
      const audioPath = safeResolveWithin(jobDir, 'audio.wav');

      const ffmpegArgs: string[] = [
        '-y',
        '-framerate',
        String(fps),
        '-i',
        framePattern,
      ];

      if (audioBase64) {
        fs.writeFileSync(audioPath, Buffer.from(audioBase64, 'base64'));
        ffmpegArgs.push('-i', audioPath);
      }

      ffmpegArgs.push(
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'fast',
        '-crf',
        '18'
      );

      if (audioBase64) {
        ffmpegArgs.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
      } else {
        ffmpegArgs.push('-an');
      }

      ffmpegArgs.push('-movflags', '+faststart', outputMp4);

      await runFfmpeg(ffmpegArgs);

      // Remove temporary JPG frames and temp audio after successful encode
      const files = fs.readdirSync(jobDir);
      for (const file of files) {
        if (file !== 'output.mp4') {
          fs.rmSync(safeResolveWithin(jobDir, file), { force: true });
        }
      }

      const stat = fs.statSync(outputMp4);
      res.json({
        downloadUrl: `/api/mp4/${jobId}/download`,
        sizeBytes: stat.size,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Ошибка финальной сборки MP4 через ffmpeg.',
      });
    }
  });

  app.get('/api/mp4/:jobId/download', (req, res) => {
    try {
      const { jobId } = req.params;
      if (!UUID_REGEX.test(jobId)) {
        res.status(400).send('Invalid job ID');
        return;
      }
      const outputMp4 = safeResolveWithin(MP4_JOBS_DIR, jobId, 'output.mp4');
      if (!fs.existsSync(outputMp4)) {
        res.status(404).send('MP4 not found');
        return;
      }
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="python-course-level1.mp4"'
      );
      fs.createReadStream(outputMp4).pipe(res);
    } catch {
      res.status(400).send('Invalid request');
    }
  });

  // --- Persistent Video Exports (allows reliable HTTP download + survives tab switches/reloads) ---
  app.get('/api/exports', (_req, res) => {
    const items = loadExportsIndex()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12);
    res.json({ items: items.map(formatStoredExport) });
  });

  app.post('/api/exports', (req, res) => {
    const rawFormat = req.query.format === 'mp4' ? 'mp4' : 'webm';
    const rawMime =
      typeof req.headers['content-type'] === 'string' &&
      req.headers['content-type'].startsWith('video/')
        ? req.headers['content-type'].split(';')[0].trim()
        : rawFormat === 'mp4'
          ? 'video/mp4'
          : 'video/webm';
    const durationSec = Math.max(0, Number(req.query.durationSec) || 0);
    const slideCount = Math.max(1, Math.round(Number(req.query.slideCount) || 1));
    const resolution = req.query.resolution === '1080p' ? '1080p' : '720p';
    const id = crypto.randomUUID();
    const fileName = `python-course-level1-${resolution}.${rawFormat}`;
    const targetPath = safeResolveWithin(EXPORTS_DIR, `${id}.${rawFormat}`);

    const MAX_BYTES = 500 * 1024 * 1024; // 500 MB
    let receivedBytes = 0;
    let aborted = false;
    const outStream = fs.createWriteStream(targetPath);

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_BYTES) {
        aborted = true;
        outStream.destroy();
        fs.rmSync(targetPath, { force: true });
        if (!res.headersSent) {
          res.status(413).json({ error: 'Видеофайл превышает лимит 500 МБ.' });
        }
        return;
      }
      if (!outStream.write(chunk)) {
        req.pause();
        outStream.once('drain', () => req.resume());
      }
    });

    req.on('error', () => {
      aborted = true;
      outStream.destroy();
      fs.rmSync(targetPath, { force: true });
    });

    req.on('end', () => {
      if (aborted) return;
      outStream.end(() => {
        if (receivedBytes === 0) {
          fs.rmSync(targetPath, { force: true });
          res.status(400).json({ error: 'Получен пустой видеофайл.' });
          return;
        }
        const entry: StoredVideoExportMeta = {
          id,
          fileName,
          format: rawFormat,
          mimeType: rawMime,
          sizeBytes: receivedBytes,
          durationSec,
          slideCount,
          createdAt: Date.now(),
        };
        const existing = loadExportsIndex();
        const updated = [entry, ...existing].slice(0, 12);
        const keptIds = new Set(updated.map((e) => e.id));
        for (const old of existing) {
          if (!keptIds.has(old.id)) {
            const oldPath = safeResolveWithin(
              EXPORTS_DIR,
              `${old.id}.${old.format}`
            );
            fs.rmSync(oldPath, { force: true });
          }
        }
        saveExportsIndex(updated);
        res.json(formatStoredExport(entry));
      });
    });
  });

  app.get('/api/exports/:id/download', (req, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).send('Invalid export ID');
        return;
      }
      const meta = loadExportsIndex().find((item) => item.id === id);
      if (!meta) {
        res.status(404).send('Video export not found');
        return;
      }
      const filePath = safeResolveWithin(EXPORTS_DIR, `${meta.id}.${meta.format}`);
      if (!fs.existsSync(filePath)) {
        res.status(404).send('Video file not found');
        return;
      }
      res.setHeader('Content-Type', meta.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${meta.fileName}"`
      );
      res.setHeader('Content-Length', String(fs.statSync(filePath).size));
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(400).send('Invalid request');
    }
  });

  app.get('/api/exports/:id/stream', (req, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).send('Invalid export ID');
        return;
      }
      const meta = loadExportsIndex().find((item) => item.id === id);
      if (!meta) {
        res.status(404).send('Video export not found');
        return;
      }
      const filePath = safeResolveWithin(EXPORTS_DIR, `${meta.id}.${meta.format}`);
      if (!fs.existsSync(filePath)) {
        res.status(404).send('Video file not found');
        return;
      }
      res.sendFile(filePath);
    } catch {
      res.status(400).send('Invalid request');
    }
  });

  app.delete('/api/exports/:id', (req, res) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid export ID' });
        return;
      }
      const existing = loadExportsIndex();
      const target = existing.find((item) => item.id === id);
      if (target) {
        const filePath = safeResolveWithin(
          EXPORTS_DIR,
          `${target.id}.${target.format}`
        );
        fs.rmSync(filePath, { force: true });
        saveExportsIndex(existing.filter((item) => item.id !== id));
      }
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'Failed to delete export' });
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App not built yet.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Server listening on http://localhost:${PORT} (ffmpeg MP4: ${FFMPEG_AVAILABLE ? 'ready' : 'unavailable'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
