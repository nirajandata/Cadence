import type { MesmModelId } from '../types';

interface ParadeeEngine {
  sampleRate: number;
  info: {
    model: string;
    build: string;
    load_ms: number;
  };
  synth: (text: string, opts?: { speed?: number }) => Promise<Float32Array>;
}

const MESM_BASE_PATH = '/mesm-tts/v5/';

export const MESM_BUNDLE_FILES = [
  'paradee.mjs',
  'engine/pdn_v5.mjs',
  'engine/pdn_v5.wasm',
  'engine/pdn_v5_r.wasm',
  'frontend/espeak_chain.mjs',
  'frontend/heteronyms.mjs',
  'frontend/kokoro-phonemize.mjs',
  'frontend/misaki.js',
  'frontend/misaki_lite.mjs',
  'frontend/plx3.mjs',
  'frontend/plx3_nn.wasm',
  'frontend/tokenizer.json',
  'frontend/tokenizer.mjs',
  'frontend/us_neon.plx3',
  'models/v59_hq.pdn5',
  'models/v59_turbo.pdn5',
  'LICENSES.md',
] as const;

const instances = new Map<MesmModelId, ParadeeEngine>();
const initPromises = new Map<MesmModelId, Promise<ParadeeEngine>>();

// Dynamic native ESM import so Vite leaves /public/mesm-tts/v5/* untouched at build time
const dynamicImport = new Function('url', 'return import(url)') as (
  url: string
) => Promise<{
  loadParadee: (opts: { model: MesmModelId; base: string }) => Promise<ParadeeEngine>;
}>;

export function float32ToWavBlob(samples: Float32Array, sampleRate = 24000): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

export async function getMesmEngine(model: MesmModelId): Promise<ParadeeEngine> {
  const cached = instances.get(model);
  if (cached) return cached;

  const inflight = initPromises.get(model);
  if (inflight) return inflight;

  const baseUrl = new URL(MESM_BASE_PATH, window.location.origin).href;
  const moduleUrl = `${baseUrl}paradee.mjs`;

  const job = (async () => {
    const mod = await dynamicImport(moduleUrl);
    const engine = await mod.loadParadee({ model, base: baseUrl });
    instances.set(model, engine);
    return engine;
  })();

  initPromises.set(model, job);
  try {
    return await job;
  } catch (err) {
    initPromises.delete(model);
    throw err;
  }
}

export async function synthesizeMesmBlob(
  text: string,
  model: MesmModelId,
  speed: number
): Promise<Blob> {
  const safeSpeed = Math.max(0.5, Math.min(3.0, speed));
  const engine = await getMesmEngine(model);
  const samples = await engine.synth(text, { speed: safeSpeed });
  return float32ToWavBlob(samples, engine.sampleRate || 24000);
}
