import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { inspectWav } from './src/utils/wav.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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

interface CacheEntry {
  audioBase64: string;
  durationSec: number;
}

const MAX_CACHE_ENTRIES = 96;
const ttsCache = new Map<string, CacheEntry>();

function setCache(key: string, value: CacheEntry): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  }
  ttsCache.set(key, value);
  if (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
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

async function generateSpeechWithRetry(params: {
  model: string;
  text: string;
  voiceName: string;
  style: string;
}): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ttsAi.models.generateContent({
        model: params.model,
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
      return base64Audio;
    } catch (err) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 0;
      const retryable = status === 429 || status >= 500 || status === 0;
      if (!retryable || attempt === 2) {
        throw err;
      }
      const delayMs = 700 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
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
        'Достигнут лимит запросов на синтез речи. Подождите несколько секунд и повторите попытку.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/tts/status', (_req, res) => {
    res.json({
      configured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      models: Array.from(ALLOWED_MODELS),
      voices: Array.from(ALLOWED_VOICES),
    });
  });

  app.post('/api/tts', async (req, res) => {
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
      const voiceName =
        typeof body.voiceName === 'string' ? body.voiceName : 'Charon';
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

      const preparedText = enhanceNarrationForHumanFlow(
        rawText,
        model,
        includeNaturalBreaths
      );
      const cacheKey = `${model}|${voiceName}|${includeNaturalBreaths}|${style}|${preparedText}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json({
          audioBase64: cached.audioBase64,
          mimeType: 'audio/wav',
          durationSec: cached.durationSec,
          cached: true,
        });
        return;
      }

      const audioBase64 = await generateSpeechWithRetry({
        model,
        text: preparedText,
        voiceName,
        style,
      });

      const wavBytes = new Uint8Array(Buffer.from(audioBase64, 'base64'));
      const meta = inspectWav(wavBytes);

      setCache(cacheKey, {
        audioBase64,
        durationSec: meta.durationSec,
      });

      res.json({
        audioBase64,
        mimeType: 'audio/wav',
        durationSec: meta.durationSec,
        cached: false,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
