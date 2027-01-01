import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lazy singleton TinyTTS instance + request serializer (prevents temp-file races)
interface TinyTTSInstance {
  speak: (
    text: string,
    options?: { output?: string; speaker?: 'FEMALE' | 'MALE'; speed?: number }
  ) => Promise<Buffer>;
  dispose?: () => Promise<void>;
}

let tinyInstance: TinyTTSInstance | null = null;
let tinyInitPromise: Promise<TinyTTSInstance> | null = null;
let synthQueue: Promise<unknown> = Promise.resolve();

// Small in-memory WAV cache so replays and repeated previews are instant
const MAX_CACHE_ENTRIES = 60;
const audioCache = new Map<string, Buffer>();

async function getTinyTTS(): Promise<TinyTTSInstance> {
  if (tinyInstance) return tinyInstance;
  if (tinyInitPromise) return tinyInitPromise;

  tinyInitPromise = (async () => {
    const TinyTTS = require('tiny-tts') as new () => TinyTTSInstance;
    const instance = new TinyTTS();
    tinyInstance = instance;
    return instance;
  })();

  try {
    return await tinyInitPromise;
  } catch (err) {
    tinyInitPromise = null;
    throw err;
  }
}

function synthesizeWav(
  text: string,
  speaker: 'FEMALE' | 'MALE',
  speed: number
): Promise<Buffer> {
  const safeSpeed = Math.max(0.5, Math.min(3.0, Math.round(speed * 20) / 20));
  const cacheKey = `${speaker}:${safeSpeed.toFixed(2)}:${text}`;
  const cached = audioCache.get(cacheKey);
  if (cached) {
    return Promise.resolve(cached);
  }

  const job = synthQueue.then(async () => {
    const hit = audioCache.get(cacheKey);
    if (hit) return hit;

    const tts = await getTinyTTS();
    const tmpFile = path.join(os.tmpdir(), `cadence-tinytts-${crypto.randomUUID()}.wav`);
    try {
      const buf = await tts.speak(text, {
        output: tmpFile,
        speaker,
        speed: safeSpeed,
      });
      const wavBuffer = Buffer.isBuffer(buf) ? buf : fs.readFileSync(tmpFile);

      if (audioCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = audioCache.keys().next().value;
        if (oldestKey) audioCache.delete(oldestKey);
      }
      audioCache.set(cacheKey, wavBuffer);
      return wavBuffer;
    } finally {
      if (fs.existsSync(tmpFile)) {
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // Ignore temp cleanup failures
        }
      }
    }
  });

  synthQueue = job.catch(() => undefined);
  return job;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Allow the unpacked Chrome extension to stream TinyTTS directly on any webpage
  app.use('/api/tts', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
  });

  app.options('/api/tts', (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, engine: 'tiny-tts', ready: tinyInstance !== null });
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Text is required.' });
        return;
      }
      const text = rawText.slice(0, 1200);
      const speaker: 'FEMALE' | 'MALE' =
        String(req.body?.speaker || 'FEMALE').toUpperCase() === 'MALE' ? 'MALE' : 'FEMALE';
      const parsedSpeed = Number(req.body?.speed ?? 1.0);
      const speed = Number.isFinite(parsedSpeed)
        ? Math.max(0.5, Math.min(3.0, parsedSpeed))
        : 1.0;

      const wav = await synthesizeWav(text, speaker, speed);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wav);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TinyTTS synthesis failed.';
      console.error('[TinyTTS API Error]', message);
      res.status(500).json({ error: 'Could not synthesize audio with TinyTTS.' });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence running on http://localhost:${PORT} (TinyTTS ready)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
