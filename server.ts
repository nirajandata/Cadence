import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

type MesmModelId = 'v59_hq' | 'v59_turbo';

interface MesmInstance {
  sampleRate: number;
  synth: (text: string, opts?: { speed?: number }) => Promise<Float32Array>;
}

const mesmInstances = new Map<MesmModelId, MesmInstance>();
const mesmInitPromises = new Map<MesmModelId, Promise<MesmInstance>>();
const MAX_CACHE_ENTRIES = 60;
const audioCache = new Map<string, Buffer>();

function resolveParadeeUrl(): string {
  const candidates = [
    path.join(__dirname, 'public', 'mesm-tts', 'v5', 'paradee.mjs'),
    path.join(__dirname, 'dist', 'mesm-tts', 'v5', 'paradee.mjs'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return pathToFileURL(candidate).href;
    }
  }
  throw new Error('Could not find mesm-tts runtime (paradee.mjs).');
}

function encodeWav16(samples: Float32Array, sampleRate: number): Buffer {
  const numSamples = samples.length;
  const byteLength = 44 + numSamples * 2;
  const buf = Buffer.allocUnsafe(byteLength);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(byteLength - 8, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), 44 + i * 2);
  }
  return buf;
}

async function getMesm(model: MesmModelId): Promise<MesmInstance> {
  const existing = mesmInstances.get(model);
  if (existing) return existing;

  const pending = mesmInitPromises.get(model);
  if (pending) return pending;

  const init = (async () => {
    const mod = (await import(resolveParadeeUrl())) as {
      loadParadee: (opts: { model: MesmModelId }) => Promise<MesmInstance>;
    };
    const instance = await mod.loadParadee({ model });
    mesmInstances.set(model, instance);
    return instance;
  })();

  mesmInitPromises.set(model, init);
  try {
    return await init;
  } catch (err) {
    mesmInitPromises.delete(model);
    throw err;
  }
}

async function synthesizeWav(text: string, model: MesmModelId, speed: number): Promise<Buffer> {
  const safeSpeed = Math.max(0.5, Math.min(3.0, Math.round(speed * 20) / 20));
  const key = `${model}:${safeSpeed.toFixed(2)}:${text}`;
  const cached = audioCache.get(key);
  if (cached) return cached;

  const tts = await getMesm(model);
  const samples = await tts.synth(text, { speed: safeSpeed });
  const wav = encodeWav16(samples, tts.sampleRate || 24000);

  if (audioCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
  audioCache.set(key, wav);
  return wav;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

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
    res.json({
      ok: true,
      engine: 'mesm-tts',
      models: Array.from(mesmInstances.keys()),
    });
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Text is required.' });
        return;
      }
      const text = rawText.slice(0, 1200);
      const model: MesmModelId =
        req.body?.model === 'v59_turbo' ? 'v59_turbo' : 'v59_hq';
      const parsedSpeed = Number(req.body?.speed ?? 1.0);
      const speed = Number.isFinite(parsedSpeed)
        ? Math.max(0.5, Math.min(3.0, parsedSpeed))
        : 1.0;

      const wav = await synthesizeWav(text, model, speed);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wav);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'mesm-tts synthesis failed.';
      console.error('[mesm-tts API Error]', message);
      res.status(500).json({ error: 'Could not synthesize audio with mesm-tts.' });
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
    console.log(`Cadence running on http://localhost:${PORT} (mesm-tts ready)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
