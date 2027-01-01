import JSZip from 'jszip';
import type { ExtensionFile, ReaderSettings } from '../types';
import { MESM_BUNDLE_FILES } from './mesmClient';
import { PDF_BUNDLE_FILES } from './pdfDocument';
import { buildPdfReaderAssets } from './pdfReaderExtension';

export function buildExtensionFiles(settings: ReaderSettings): ExtensionFile[] {
  const defaultConfig = {
    engineMode: settings.engineMode || 'mesm',
    mesmModel: settings.mesmModel || 'v59_hq',
    rate: Number(settings.rate.toFixed(2)),
    pitch: Number(settings.pitch.toFixed(2)),
    volume: Number(settings.volume.toFixed(2)),
    voiceURI: settings.voiceURI || '',
    highlightMode: settings.highlightMode || 'sentence-and-word',
    highlightColor: settings.highlightColor || 'amber',
    autoScroll: settings.autoScroll,
    clickToRead: true,
    pauseBetweenSentencesMs: settings.pauseBetweenSentencesMs,
  };

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Cadence - Free Read Aloud',
      version: '1.5.3',
      description:
        'Offline Read Aloud for webpages and PDFs with bundled mesm-tts WebAssembly (Heart v5.9), click-to-read paragraphs, and live highlighting.',
      permissions: ['activeTab', 'scripting', 'storage', 'contextMenus', 'offscreen'],
      host_permissions: ['file:///*'],
      content_security_policy: {
        extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
      },
      action: {
        default_title: 'Cadence Read Aloud',
        default_popup: 'popup.html',
        default_icon: {
          '16': 'icons/icon16.png',
          '32': 'icons/icon32.png',
          '48': 'icons/icon48.png',
          '128': 'icons/icon128.png',
        },
      },
      icons: {
        '16': 'icons/icon16.png',
        '32': 'icons/icon32.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
      background: {
        service_worker: 'background.js',
      },
      commands: {
        'toggle-read-aloud': {
          suggested_key: {
            default: 'Alt+Shift+R',
          },
          description: 'Start or pause Cadence Read Aloud on the current page',
        },
      },
      content_scripts: [
        {
          matches: ['http://*/*', 'https://*/*'],
          js: ['content.js'],
          css: ['content.css'],
          run_at: 'document_idle',
        },
      ],
    },
    null,
    2
  );

  const offscreenHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Cadence mesm-tts Audio Engine</title>
  </head>
  <body>
    <script type="module" src="offscreen.js"></script>
  </body>
</html>
`;

  const offscreenJs = `// Cadence offline mesm-tts WebAssembly audio engine (runs inside MV3 offscreen document)
import { loadParadee } from './mesm/paradee.mjs';

const engines = new Map();
const initPromises = new Map();
let activeAudio = null;
let activeUrl = null;
let progressTimer = null;
let activeMeta = null;
let runId = 0;

function float32ToWavBlob(samples, sampleRate = 24000) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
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
  let off = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(off, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    off += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function getEngine(model) {
  const id = model === 'v59_turbo' ? 'v59_turbo' : 'v59_hq';
  if (engines.has(id)) return engines.get(id);
  if (initPromises.has(id)) return initPromises.get(id);

  const job = loadParadee({ model: id, base: chrome.runtime.getURL('mesm/') }).then((inst) => {
    engines.set(id, inst);
    return inst;
  });
  initPromises.set(id, job);
  try {
    return await job;
  } catch (err) {
    initPromises.delete(id);
    throw err;
  }
}

function stopCurrent() {
  runId += 1;
  if (progressTimer !== null) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio = null;
  }
  if (activeUrl) {
    URL.revokeObjectURL(activeUrl);
    activeUrl = null;
  }
  activeMeta = null;
}

function emitEvent(meta, payload) {
  if (!meta || meta.tabId == null) return;
  chrome.runtime.sendMessage({
    type: 'CADENCE_MESM_EVENT',
    tabId: meta.tabId,
    token: meta.token,
    ...payload,
  }).catch(() => {});
}

async function handlePlay(msg) {
  stopCurrent();
  const id = runId;
  const meta = { tabId: msg.tabId ?? null, token: msg.token ?? 0 };
  activeMeta = meta;

  try {
    const engine = await getEngine(msg.model);
    if (runId !== id) return;

    const speed = Math.max(0.5, Math.min(3.0, Number(msg.speed) || 1.0));
    const samples = await engine.synth(String(msg.text || ''), { speed });
    if (runId !== id) return;

    const blob = float32ToWavBlob(samples, engine.sampleRate || 24000);
    const url = URL.createObjectURL(blob);
    activeUrl = url;

    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, Number(msg.volume ?? 1)));
    activeAudio = audio;

    audio.onended = () => {
      if (runId !== id) return;
      if (progressTimer !== null) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
        activeUrl = null;
      }
      activeAudio = null;
      emitEvent(meta, { event: 'ended' });
    };

    audio.onerror = () => {
      if (runId !== id) return;
      emitEvent(meta, { event: 'error', error: 'Audio playback error.' });
      stopCurrent();
    };

    await audio.play();
    if (runId !== id) return;

    progressTimer = setInterval(() => {
      if (runId !== id || !activeAudio) return;
      if (activeAudio.duration && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
        emitEvent(meta, {
          event: 'progress',
          currentTime: activeAudio.currentTime,
          duration: activeAudio.duration,
        });
      }
    }, 65);
  } catch (err) {
    if (runId !== id) return;
    emitEvent(meta, {
      event: 'error',
      error: err instanceof Error ? err.message : 'mesm-tts failed to synthesize.',
    });
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'offscreen') return;
  if (msg.cmd === 'MESM_PLAY' || msg.cmd === 'MESM_PREVIEW') {
    void handlePlay(msg);
  } else if (msg.cmd === 'MESM_PAUSE') {
    if (activeAudio) activeAudio.pause();
  } else if (msg.cmd === 'MESM_RESUME') {
    if (activeAudio) void activeAudio.play().catch(() => {});
  } else if (msg.cmd === 'MESM_STOP') {
    stopCurrent();
  }
});
`;

  const backgroundJs = `// Cadence Read Aloud - Manifest V3 service worker
const MENU_READ_ALOUD = 'cadence-read-aloud';
const OFFSCREEN_URL = 'offscreen.html';
let creatingOffscreen = null;

async function ensureOffscreen() {
  if (chrome.runtime.getContexts) {
    const existing = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)],
    });
    if (existing.length > 0) return;
  }
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: ['AUDIO_PLAYBACK'],
        justification: 'Synthesize and play bundled mesm-tts WebAssembly audio offline.',
      })
      .catch(() => {})
      .finally(() => {
        creatingOffscreen = null;
      });
  }
  await creatingOffscreen;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_READ_ALOUD,
      title: 'Read aloud with Cadence',
      contexts: ['page', 'selection', 'frame'],
    });
  });
});

function isPdfUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl);
    if (u.pathname.toLowerCase().endsWith('.pdf')) return true;
    if (u.href.toLowerCase().includes('application/pdf')) return true;
    if (/^\\/pdf(\\/|$)/i.test(u.pathname) && u.searchParams.has('file')) return true;
  } catch {
    return /\\.pdf($|[?#])/i.test(rawUrl);
  }
  return false;
}

function isCadencePdfTab(rawUrl) {
  return typeof rawUrl === 'string' && rawUrl.startsWith(chrome.runtime.getURL('pdf-reader.html'));
}

function openPdfReader(srcUrl, replaceTabId) {
  const base = chrome.runtime.getURL('pdf-reader.html');
  const url = srcUrl ? base + '?src=' + encodeURIComponent(srcUrl) : base;
  if (typeof replaceTabId === 'number' && replaceTabId >= 0) {
    chrome.tabs.update(replaceTabId, { url });
  } else {
    chrome.tabs.create({ url });
  }
}

async function sendToTab(tabId, message, tabUrl) {
  if (isCadencePdfTab(tabUrl)) {
    chrome.tabs.sendMessage(tabId, { type: 'CADENCE_PDF_TOGGLE' }).catch(() => {});
    return;
  }
  if (isPdfUrl(tabUrl)) {
    openPdfReader(tabUrl, tabId);
    return;
  }
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    try {
      await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      await chrome.tabs.sendMessage(tabId, message);
    } catch {
      openPdfReader(tabUrl && !/^chrome/i.test(tabUrl) ? tabUrl : '', tabId);
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === MENU_READ_ALOUD) {
    sendToTab(
      tab.id,
      {
        type: 'CADENCE_SMART_READ',
        selectionText: info.selectionText || '',
      },
      tab.url
    );
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-read-aloud') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    sendToTab(tab.id, { type: 'CADENCE_TOGGLE' }, tab.url);
  }
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'CADENCE_OPEN_PDF_READER') {
    openPdfReader(msg.src || '', typeof msg.tabId === 'number' ? msg.tabId : undefined);
  } else if (msg?.type === 'CADENCE_MESM_CMD') {
    const tabId = sender.tab?.id ?? msg.tabId ?? null;
    ensureOffscreen().then(() => {
      chrome.runtime.sendMessage({
        target: 'offscreen',
        cmd: msg.cmd,
        tabId,
        token: msg.token,
        text: msg.text,
        model: msg.model,
        speed: msg.speed,
        volume: msg.volume,
      }).catch(() => {});
    });
  } else if (msg?.type === 'CADENCE_MESM_EVENT' && msg.tabId != null) {
    chrome.tabs.sendMessage(msg.tabId, msg).catch(() => {});
  }
});
`;

  const contentCss = `/* Cadence floating Read Aloud toolbar (Dark Mode) */
#cadence-bar {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483646;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.96);
  backdrop-filter: blur(12px);
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1;
}

#cadence-bar button {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  height: 30px;
  padding: 0 6px;
  border-radius: 8px;
  font-weight: 600;
  color: #e2e8f0;
  transition: background 140ms ease;
}

#cadence-bar button:hover {
  background: rgba(59, 130, 246, 0.22);
  color: #ffffff;
}

#cadence-bar button.cadence-primary {
  background: #2563eb;
  color: #ffffff;
  padding: 0 10px;
}

#cadence-bar button.cadence-primary:hover {
  background: #3b82f6;
}

#cadence-bar button.cadence-toggle-on {
  background: rgba(37, 99, 235, 0.28);
  color: #93c5fd;
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.45);
}

#cadence-bar button.cadence-toggle-on:hover {
  background: rgba(37, 99, 235, 0.4);
  color: #ffffff;
}

#cadence-bar select {
  max-width: 170px;
  height: 30px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: #1e293b;
  color: #f1f5f9;
  color-scheme: dark;
  font-size: 12px;
}

#cadence-bar .cadence-meta {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  opacity: 0.78;
  padding: 0 4px;
  white-space: nowrap;
}

/* Subtle click-to-read hover indicator when Cadence bar is open */
.cadence-click-mode .cadence-readable-hover {
  cursor: pointer !important;
  outline: 1.5px dashed rgba(96, 165, 250, 0.65) !important;
  outline-offset: 3px !important;
  border-radius: 4px !important;
  background-color: rgba(59, 130, 246, 0.08) !important;
}

/* Block-level fallback highlight */
.cadence-active-block {
  border-radius: 4px;
  transition: background-color 140ms ease;
}

.cadence-highlight-amber {
  background-color: rgba(250, 204, 21, 0.28) !important;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.28);
}

.cadence-highlight-blue {
  background-color: rgba(59, 130, 246, 0.24) !important;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.24);
}

.cadence-highlight-mint {
  background-color: rgba(16, 185, 129, 0.22) !important;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.22);
}

.cadence-highlight-lavender {
  background-color: rgba(139, 92, 246, 0.24) !important;
  box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.24);
}
`;

  const contentJs = `(() => {
  if (window.__cadenceLoaded) return;
  window.__cadenceLoaded = true;

  const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};

  const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;
  const ENHANCED_RE = /enhanced|premium|google uk english female|google uk english|google us english|google|samantha|daniel|moira|tessa|karen/i;
  const ROBOTIC_RE = /microsoft david|microsoft zira|microsoft mark|microsoft richard|microsoft linda|espeak|festival|compact|zarvox|fred|albert|ralph|bruce/i;
  const BLOCK_SELECTOR = 'h1, h2, h3, h4, p, li, blockquote';
  const IGNORE_SELECTOR = '#cadence-bar, nav, header, footer, aside, script, style, noscript';
  const INTERACTIVE_SELECTOR = 'a, button, input, textarea, select, label, summary, [role="button"], [contenteditable="true"]';

  const HIGHLIGHT_PALETTE = {
    amber: {
      sentenceBg: 'rgba(250, 204, 21, 0.24)',
      wordBg: 'rgba(250, 204, 21, 0.58)',
      wordText: '#0f172a',
      underline: '#facc15',
    },
    blue: {
      sentenceBg: 'rgba(59, 130, 246, 0.24)',
      wordBg: 'rgba(59, 130, 246, 0.62)',
      wordText: '#ffffff',
      underline: '#60a5fa',
    },
    mint: {
      sentenceBg: 'rgba(16, 185, 129, 0.22)',
      wordBg: 'rgba(16, 185, 129, 0.56)',
      wordText: '#052e16',
      underline: '#34d399',
    },
    lavender: {
      sentenceBg: 'rgba(139, 92, 246, 0.24)',
      wordBg: 'rgba(139, 92, 246, 0.6)',
      wordText: '#ffffff',
      underline: '#a78bfa',
    },
  };

  const SUPPORTS_CSS_HIGHLIGHT =
    typeof CSS !== 'undefined' &&
    'highlights' in CSS &&
    typeof Highlight !== 'undefined';

  let config = { ...DEFAULT_CONFIG };
  let items = [];
  let currentIndex = 0;
  let currentWordIndex = -1;
  let currentStops = [];
  let state = 'idle';
  let activeEl = null;
  let hoveredEl = null;
  let barEl = null;
  let highlightStyleEl = null;
  let browserWordTimer = null;
  let browserWordStartTimer = null;
  let runToken = 0;

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(DEFAULT_CONFIG, (saved) => {
        config = { ...DEFAULT_CONFIG, ...saved };
        resolve(config);
      });
    });
  }

  function ensureHighlightStyles() {
    if (!SUPPORTS_CSS_HIGHLIGHT) return;
    if (!highlightStyleEl || !document.head.contains(highlightStyleEl)) {
      highlightStyleEl = document.createElement('style');
      highlightStyleEl.id = 'cadence-highlight-style';
      document.head.appendChild(highlightStyleEl);
    }
    const palette = HIGHLIGHT_PALETTE[config.highlightColor] || HIGHLIGHT_PALETTE.amber;
    const mode = config.highlightMode || 'sentence-and-word';

    const sentenceRule =
      mode === 'underline'
        ? 'background-color: transparent; text-decoration-line: underline; text-decoration-style: solid; text-decoration-thickness: 2.5px; text-decoration-color: ' + palette.underline + ';'
        : 'background-color: ' + palette.sentenceBg + ';';

    const wordRule =
      'background-color: ' + palette.wordBg + '; color: ' + palette.wordText + ';';

    highlightStyleEl.textContent =
      '::highlight(cadence-sentence) { ' + sentenceRule + ' }\\n' +
      '::highlight(cadence-word) { ' + wordRule + ' }';
  }

  function normalizeForSpeech(text) {
    return text
      .replace(/https?:\\/\\/(?:www\\.)?([^/\\s]+)[^\\s]*/gi, '$1')
      .replace(/[\`*_#]+/g, '')
      .replace(/\\be\\.g\\.,?\\s*/gi, 'for example, ')
      .replace(/\\bi\\.e\\.,?\\s*/gi, 'that is, ')
      .replace(/\\betc\\./gi, 'et cetera')
      .replace(/\\bvs\\.\\s*/gi, 'versus ')
      .replace(/\\bDr\\.\\s+/g, 'Doctor ')
      .replace(/\\bMr\\.\\s+/g, 'Mister ')
      .replace(/\\bMrs\\.\\s+/g, 'Missus ')
      .replace(/\\s*&\\s*/g, ' and ')
      .replace(/\\s*[—–]\\s*/g, ', ')
      .replace(/(\\d+(?:\\.\\d+)?)\\s*[x×]\\b/gi, '$1 times')
      .replace(/\\s{2,}/g, ' ')
      .trim();
  }

  function buildWordSpans(sentenceText) {
    const words = [];
    const re = /\\S+/g;
    let m;
    while ((m = re.exec(sentenceText)) !== null) {
      words.push({ text: m[0], start: m.index, end: m.index + m[0].length });
    }
    return words;
  }

  function buildWordWeightStops(words) {
    if (!words || !words.length) return [];
    const weights = words.map((w) => {
      let wt = Math.max(1.5, w.text.length * 0.85 + 1.2);
      if (/[,;:]$/.test(w.text)) wt += 2.2;
      if (/[.!?]["'”’)]*$/.test(w.text)) wt += 3.0;
      return wt;
    });
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    return weights.map((wt) => {
      acc += wt / total;
      return acc;
    });
  }

  function findWordIndexAtProgress(stops, progress) {
    if (!stops || !stops.length) return -1;
    const p = Math.max(0, Math.min(0.9999, progress));
    for (let i = 0; i < stops.length; i += 1) {
      if (p <= stops[i]) return i;
    }
    return stops.length - 1;
  }

  function findWordIndexAtChar(words, charIndex) {
    if (!words || !words.length) return -1;
    for (let i = 0; i < words.length; i += 1) {
      if (charIndex >= words[i].start && charIndex < words[i].end) return i;
      if (i + 1 < words.length && charIndex >= words[i].end && charIndex < words[i + 1].start) {
        return i + 1;
      }
    }
    return words.length - 1;
  }

  function splitIntoNaturalSentences(text) {
    const cleaned = text.replace(/\\s+/g, ' ').trim();
    if (!cleaned) return [];
    const re = /[^.!?]+[.!?]+["'”’)]*|[^.!?]+$/g;
    const out = [];
    let match;
    while ((match = re.exec(cleaned)) !== null) {
      const raw = match[0];
      const leadingTrim = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const start = match.index + leadingTrim;
      out.push({
        text: trimmed,
        start,
        end: start + trimmed.length,
        words: buildWordSpans(trimmed),
      });
    }
    return out;
  }

  function buildNormalizedTextMap(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.parentElement) return NodeFilter.FILTER_REJECT;
        const tag = node.parentElement.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    const map = [];
    let text = '';
    let prevSpace = true;
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue || '';
      for (let i = 0; i < value.length; i += 1) {
        const ch = value[i];
        const isSpace = /\\s/.test(ch);
        if (isSpace) {
          if (!prevSpace) {
            map.push({ node, offset: i });
            text += ' ';
            prevSpace = true;
          }
        } else {
          map.push({ node, offset: i });
          text += ch;
          prevSpace = false;
        }
      }
    }

    if (text.endsWith(' ')) {
      text = text.slice(0, -1);
      map.pop();
    }
    return { text, map };
  }

  function createRangeFromMap(textMap, startIdx, endIdx) {
    if (!textMap || !textMap.map.length) return null;
    const s = Math.max(0, Math.min(startIdx, textMap.map.length - 1));
    const e = Math.max(s + 1, Math.min(endIdx, textMap.map.length));
    const startPt = textMap.map[s];
    const endPt = textMap.map[e - 1];
    if (!startPt || !endPt) return null;
    if (!startPt.node.isConnected || !endPt.node.isConnected) return null;
    try {
      const range = document.createRange();
      range.setStart(startPt.node, startPt.offset);
      range.setEnd(endPt.node, Math.min(endPt.offset + 1, (endPt.node.nodeValue || '').length));
      return range;
    } catch {
      return null;
    }
  }

  function getNormalizedOffsetAtPoint(el, textMap, clientX, clientY) {
    if (!textMap || !textMap.map.length) return 0;
    let targetNode = null;
    let targetOffset = 0;
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(clientX, clientY);
      if (r) {
        targetNode = r.startContainer;
        targetOffset = r.startOffset;
      }
    } else if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(clientX, clientY);
      if (p) {
        targetNode = p.offsetNode;
        targetOffset = p.offset;
      }
    }
    if (!targetNode || !el.contains(targetNode)) return 0;
    for (let i = 0; i < textMap.map.length; i += 1) {
      const pt = textMap.map[i];
      if (pt.node === targetNode && pt.offset >= targetOffset) {
        return i;
      }
    }
    return 0;
  }

  function rankVoices() {
    const raw = window.speechSynthesis.getVoices() || [];
    return raw.slice().sort((a, b) => {
      const score = (v) => {
        const s = v.name + ' ' + v.voiceURI;
        if (ROBOTIC_RE.test(s)) return 1;
        if (NATURAL_RE.test(s)) return 120;
        if (/google uk english female/i.test(s)) return 95;
        if (ENHANCED_RE.test(s)) return 75;
        return 20;
      };
      return score(b) - score(a);
    });
  }

  function stopWordTimers() {
    if (browserWordTimer !== null) {
      clearInterval(browserWordTimer);
      browserWordTimer = null;
    }
    if (browserWordStartTimer !== null) {
      clearTimeout(browserWordStartTimer);
      browserWordStartTimer = null;
    }
  }

  function sendMesmCmd(cmd, extra = {}) {
    chrome.runtime.sendMessage({
      type: 'CADENCE_MESM_CMD',
      cmd,
      ...extra,
    }).catch(() => {});
  }

  function clearBlockFallbackHighlight() {
    if (activeEl) {
      activeEl.classList.remove(
        'cadence-active-block',
        'cadence-highlight-amber',
        'cadence-highlight-blue',
        'cadence-highlight-mint',
        'cadence-highlight-lavender'
      );
      activeEl = null;
    }
  }

  function clearHighlight() {
    if (SUPPORTS_CSS_HIGHLIGHT) {
      CSS.highlights.delete('cadence-sentence');
      CSS.highlights.delete('cadence-word');
    }
    clearBlockFallbackHighlight();
  }

  function applyHighlight(item, wordIndex, shouldScroll) {
    clearHighlight();
    if (!item) return;

    const mode = config.highlightMode || 'sentence-and-word';
    const showSentence = mode === 'sentence-and-word' || mode === 'sentence' || mode === 'underline';
    const showWord = mode === 'sentence-and-word' || mode === 'word';

    let usedCustomHighlight = false;
    if (SUPPORTS_CSS_HIGHLIGHT && item.textMap) {
      ensureHighlightStyles();
      const sRange = createRangeFromMap(item.textMap, item.startOffset, item.endOffset);
      if (sRange) {
        if (showSentence) {
          CSS.highlights.set('cadence-sentence', new Highlight(sRange));
        }
        if (showWord && typeof wordIndex === 'number' && wordIndex >= 0 && item.words && item.words[wordIndex]) {
          const w = item.words[wordIndex];
          const wRange = createRangeFromMap(
            item.textMap,
            item.startOffset + w.start,
            item.startOffset + w.end
          );
          if (wRange) {
            CSS.highlights.set('cadence-word', new Highlight(wRange));
          }
        }
        usedCustomHighlight = true;

        if (shouldScroll && config.autoScroll) {
          const rect = sRange.getBoundingClientRect();
          const vh = window.innerHeight || document.documentElement.clientHeight;
          if (rect.top < 90 || rect.bottom > vh - 70) {
            const targetTop = window.scrollY + rect.top - vh * 0.42;
            window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
          }
        }
      }
    }

    if (!usedCustomHighlight && item.el) {
      item.el.classList.add('cadence-active-block', 'cadence-highlight-' + (config.highlightColor || 'amber'));
      activeEl = item.el;
      if (shouldScroll && config.autoScroll) {
        item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function updateWordHighlight(item, wordIndex) {
    if (!item || wordIndex === currentWordIndex) return;
    currentWordIndex = wordIndex;
    applyHighlight(item, wordIndex, false);
  }

  function isReadableBlock(el) {
    if (!el || !el.matches || !el.matches(BLOCK_SELECTOR)) return false;
    if (el.closest(IGNORE_SELECTOR)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const text = (el.innerText || '').replace(/\\s+/g, ' ').trim();
    return text.length >= 12;
  }

  function extractPageBlocks() {
    const root = document.querySelector('article, main, [role="main"]') || document.body;
    let nodes = Array.from(root.querySelectorAll(BLOCK_SELECTOR));
    if (nodes.length < 3 && root !== document.body) {
      nodes = Array.from(document.body.querySelectorAll(BLOCK_SELECTOR));
    }

    const chunks = [];
    nodes.forEach((el) => {
      if (!isReadableBlock(el)) return;
      if (el.querySelector('p, li, blockquote')) return;
      const textMap = buildNormalizedTextMap(el);
      if (textMap.text.length < 12) return;
      splitIntoNaturalSentences(textMap.text).forEach((s) => {
        chunks.push({
          text: s.text,
          el,
          textMap,
          startOffset: s.start,
          endOffset: s.end,
          words: s.words,
        });
      });
    });
    return chunks;
  }

  function findSentenceIndexForPoint(blockEl, clientX, clientY) {
    if (!blockEl) return -1;
    let firstForBlock = -1;
    let textMap = null;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].el === blockEl) {
        if (firstForBlock === -1) {
          firstForBlock = i;
          textMap = items[i].textMap;
        }
      }
    }
    if (firstForBlock === -1) return -1;
    const clickedOffset = getNormalizedOffsetAtPoint(blockEl, textMap, clientX, clientY);
    for (let i = firstForBlock; i < items.length && items[i].el === blockEl; i += 1) {
      if (clickedOffset >= items[i].startOffset && clickedOffset <= items[i].endOffset) {
        return i;
      }
    }
    return firstForBlock;
  }

  function clearHoverHighlight() {
    if (hoveredEl) {
      hoveredEl.classList.remove('cadence-readable-hover');
      hoveredEl = null;
    }
  }

  function syncClickModeClass() {
    const active = Boolean(barEl && document.body.contains(barEl) && config.clickToRead !== false);
    document.body.classList.toggle('cadence-click-mode', active);
    if (!active) clearHoverHighlight();
    if (barEl) {
      const btn = barEl.querySelector('[data-action="click-mode"]');
      if (btn) btn.classList.toggle('cadence-toggle-on', config.clickToRead !== false);
    }
  }

  function handlePointerMove(e) {
    if (!barEl || config.clickToRead === false) {
      clearHoverHighlight();
      return;
    }
    if (e.target.closest && (e.target.closest('#cadence-bar') || e.target.closest(INTERACTIVE_SELECTOR))) {
      clearHoverHighlight();
      return;
    }
    const block = e.target.closest ? e.target.closest(BLOCK_SELECTOR) : null;
    if (!block || !isReadableBlock(block) || block.querySelector('p, li, blockquote')) {
      clearHoverHighlight();
      return;
    }
    if (hoveredEl !== block) {
      clearHoverHighlight();
      hoveredEl = block;
      block.classList.add('cadence-readable-hover');
    }
  }

  function handleDocumentClick(e) {
    if (!barEl || config.clickToRead === false) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const sel = window.getSelection()?.toString().trim();
    if (sel && sel.length > 0) return;
    if (e.target.closest && (e.target.closest('#cadence-bar') || e.target.closest(INTERACTIVE_SELECTOR))) {
      return;
    }
    const block = e.target.closest ? e.target.closest(BLOCK_SELECTOR) : null;
    if (!block || !isReadableBlock(block)) return;
    if (block.querySelector('p, li, blockquote')) return;

    let targetIdx = findSentenceIndexForPoint(block, e.clientX, e.clientY);
    if (targetIdx === -1) {
      const rebuilt = extractPageBlocks();
      if (rebuilt.length) {
        items = rebuilt;
        targetIdx = findSentenceIndexForPoint(block, e.clientX, e.clientY);
      }
    }
    if (targetIdx === -1) return;

    e.preventDefault();
    e.stopPropagation();
    currentIndex = targetIdx;
    speakCurrent();
  }

  function ensureBar() {
    if (barEl && document.body.contains(barEl)) {
      syncClickModeClass();
      return barEl;
    }
    barEl = document.createElement('div');
    barEl.id = 'cadence-bar';
    barEl.innerHTML = \`
      <button data-action="prev" title="Previous sentence">◀</button>
      <button data-action="toggle" class="cadence-primary" title="Play / Pause">Pause</button>
      <button data-action="next" title="Next sentence">▶</button>
      <button data-action="click-mode" title="Click any paragraph to start reading from there">Click</button>
      <button data-action="slower" title="Slower">−</button>
      <span class="cadence-meta" data-role="rate">\${config.rate.toFixed(2)}×</span>
      <button data-action="faster" title="Faster">+</button>
      <select data-role="engine" aria-label="Engine">
        <option value="mesm">mesm-tts</option>
        <option value="browser">Browser</option>
      </select>
      <select data-role="voice" aria-label="Voice"></select>
      <span class="cadence-meta" data-role="progress">1/1</span>
      <button data-action="close" title="Close">✕</button>
    \`;

    barEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'prev') jumpTo(currentIndex - 1);
      if (action === 'next') jumpTo(currentIndex + 1);
      if (action === 'toggle') togglePlayPause();
      if (action === 'click-mode') {
        config.clickToRead = config.clickToRead === false;
        chrome.storage.sync.set({ clickToRead: config.clickToRead });
        syncClickModeClass();
      }
      if (action === 'close') stopAndClose();
      if (action === 'slower') updateRate(Math.max(0.5, Number((config.rate - 0.1).toFixed(2))));
      if (action === 'faster') updateRate(Math.min(3, Number((config.rate + 0.1).toFixed(2))));
    });

    barEl.querySelector('[data-role="engine"]').addEventListener('change', (e) => {
      config.engineMode = e.target.value;
      chrome.storage.sync.set({ engineMode: config.engineMode });
      populateVoiceSelect();
      if (state === 'playing') speakCurrent();
    });

    barEl.querySelector('[data-role="voice"]').addEventListener('change', (e) => {
      if (config.engineMode === 'mesm') {
        config.mesmModel = e.target.value;
        chrome.storage.sync.set({ mesmModel: config.mesmModel });
      } else {
        config.voiceURI = e.target.value;
        chrome.storage.sync.set({ voiceURI: config.voiceURI });
      }
      if (state === 'playing') speakCurrent();
    });

    document.body.appendChild(barEl);
    populateVoiceSelect();
    syncClickModeClass();
    return barEl;
  }

  function populateVoiceSelect() {
    if (!barEl) return;
    const engineSelect = barEl.querySelector('[data-role="engine"]');
    if (engineSelect) engineSelect.value = config.engineMode || 'mesm';
    const select = barEl.querySelector('[data-role="voice"]');
    select.innerHTML = '';

    if (config.engineMode === 'mesm') {
      [
        { value: 'v59_hq', label: 'Heart v5.9 HQ' },
        { value: 'v59_turbo', label: 'Heart v5.9 Turbo' },
      ].forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m.value;
        opt.textContent = m.label;
        if (m.value === (config.mesmModel || 'v59_hq')) opt.selected = true;
        select.appendChild(opt);
      });
      return;
    }

    const voices = rankVoices();
    voices.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      const tag = NATURAL_RE.test(v.name) ? ' ★' : '';
      opt.textContent = v.name.replace(/^Microsoft\\s+/i, '').slice(0, 26) + tag;
      if (v.voiceURI === config.voiceURI) opt.selected = true;
      select.appendChild(opt);
    });
  }

  function syncBar() {
    if (!barEl) return;
    barEl.querySelector('[data-role="rate"]').textContent = config.rate.toFixed(2).replace(/\\.00$/, '') + '×';
    barEl.querySelector('[data-role="progress"]').textContent = items.length ? (currentIndex + 1) + '/' + items.length : '0/0';
    barEl.querySelector('[data-action="toggle"]').textContent = state === 'playing' ? 'Pause' : 'Play';
    syncClickModeClass();
  }

  function updateRate(nextRate) {
    config.rate = nextRate;
    chrome.storage.sync.set({ rate: nextRate });
    syncBar();
    if (state === 'playing') speakCurrent();
  }

  function advanceToNext(token) {
    if (runToken !== token || state !== 'playing') return;
    if (currentIndex + 1 < items.length) {
      currentIndex += 1;
      setTimeout(() => {
        if (runToken === token && state === 'playing') speakCurrent();
      }, config.pauseBetweenSentencesMs || 120);
    } else {
      stopAndClose();
    }
  }

  function speakBrowserItem(item, token) {
    stopWordTimers();
    sendMesmCmd('MESM_STOP');
    window.speechSynthesis.cancel();
    const spokenText = normalizeForSpeech(item.text);
    const utterance = new SpeechSynthesisUtterance(spokenText);
    const voices = rankVoices();
    const picked = voices.find((v) => v.voiceURI === config.voiceURI) || voices[0];
    if (picked) {
      utterance.voice = picked;
      utterance.lang = picked.lang;
    }
    utterance.rate = config.rate;
    utterance.pitch = config.pitch;
    utterance.volume = config.volume;

    currentWordIndex = 0;
    applyHighlight(item, 0, true);
    state = 'playing';
    syncBar();

    let boundarySeen = false;
    const words = item.words || [];
    const msPerWord = Math.max(95, Math.round(60000 / (160 * Math.max(0.5, config.rate))));
    let fallbackIdx = 0;

    browserWordStartTimer = setTimeout(() => {
      if (runToken !== token || boundarySeen || state !== 'playing') return;
      browserWordTimer = setInterval(() => {
        if (runToken !== token || boundarySeen || state !== 'playing') {
          stopWordTimers();
          return;
        }
        fallbackIdx += 1;
        if (fallbackIdx < words.length) {
          updateWordHighlight(item, fallbackIdx);
        } else {
          stopWordTimers();
        }
      }, msPerWord);
    }, 260);

    utterance.onboundary = (event) => {
      if (runToken !== token) return;
      if (event.name === 'word' || typeof event.charIndex === 'number') {
        boundarySeen = true;
        if (browserWordTimer !== null) {
          clearInterval(browserWordTimer);
          browserWordTimer = null;
        }
        const idx = findWordIndexAtChar(words, event.charIndex);
        updateWordHighlight(item, idx);
      }
    };

    utterance.onend = () => {
      stopWordTimers();
      advanceToNext(token);
    };

    utterance.onerror = () => {
      stopWordTimers();
    };

    setTimeout(() => {
      if (runToken === token && state === 'playing') {
        window.speechSynthesis.speak(utterance);
      }
    }, 25);
  }

  function speakMesmItem(item, token) {
    stopWordTimers();
    window.speechSynthesis.cancel();
    currentWordIndex = 0;
    currentStops = buildWordWeightStops(item.words);
    applyHighlight(item, 0, true);
    state = 'playing';
    syncBar();

    sendMesmCmd('MESM_PLAY', {
      token,
      text: normalizeForSpeech(item.text),
      model: config.mesmModel || 'v59_hq',
      speed: Number(config.rate) || 1.0,
      volume: Math.max(0, Math.min(1, Number(config.volume ?? 1))),
    });
  }

  function speakCurrent() {
    if (!items.length || currentIndex >= items.length) {
      stopAndClose();
      return;
    }
    runToken += 1;
    const token = runToken;
    stopWordTimers();
    sendMesmCmd('MESM_STOP');
    window.speechSynthesis.cancel();
    const item = items[currentIndex];
    if (config.engineMode === 'mesm') {
      speakMesmItem(item, token);
    } else {
      speakBrowserItem(item, token);
    }
  }

  function jumpTo(index) {
    if (!items.length) return;
    currentIndex = Math.max(0, Math.min(index, items.length - 1));
    speakCurrent();
  }

  function togglePlayPause() {
    if (state === 'playing') {
      stopWordTimers();
      if (config.engineMode === 'mesm') sendMesmCmd('MESM_PAUSE');
      else window.speechSynthesis.pause();
      state = 'paused';
      syncBar();
    } else if (state === 'paused') {
      state = 'playing';
      if (config.engineMode === 'mesm') sendMesmCmd('MESM_RESUME');
      else window.speechSynthesis.resume();
      syncBar();
    } else {
      startPage();
    }
  }

  function stopAndClose() {
    runToken += 1;
    stopWordTimers();
    sendMesmCmd('MESM_STOP');
    window.speechSynthesis.cancel();
    state = 'idle';
    currentWordIndex = -1;
    clearHighlight();
    clearHoverHighlight();
    document.body.classList.remove('cadence-click-mode');
    if (barEl) {
      barEl.remove();
      barEl = null;
    }
  }

  async function startPage(startIdx) {
    await loadSettings();
    items = extractPageBlocks();
    if (!items.length) return;
    currentIndex = typeof startIdx === 'number' && startIdx >= 0 ? Math.min(startIdx, items.length - 1) : 0;
    ensureBar();
    speakCurrent();
  }

  function getNormalizedOffsetForDomPoint(el, textMap, targetNode, targetOffset) {
    if (!textMap || !textMap.map.length || !targetNode || !el.contains(targetNode)) return -1;
    if (targetNode.nodeType === Node.TEXT_NODE) {
      for (let i = 0; i < textMap.map.length; i += 1) {
        const pt = textMap.map[i];
        if (pt.node === targetNode && pt.offset >= targetOffset) {
          return i;
        }
      }
      for (let i = textMap.map.length - 1; i >= 0; i -= 1) {
        if (textMap.map[i].node === targetNode) {
          return i;
        }
      }
    }
    for (let i = 0; i < textMap.map.length; i += 1) {
      const pt = textMap.map[i];
      try {
        const r = document.createRange();
        r.setStart(targetNode, targetOffset);
        r.collapse(true);
        if (r.comparePoint(pt.node, pt.offset) >= 0) {
          return i;
        }
      } catch {
        break;
      }
    }
    return 0;
  }

  function findSentenceIndexForSelection(range) {
    if (!range || !items.length) return -1;
    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? range.startContainer
        : range.startContainer.parentElement;
    if (!startEl) return -1;

    let firstForBlock = -1;
    let blockEl = null;
    let textMap = null;
    const closestBlock = startEl.closest ? startEl.closest(BLOCK_SELECTOR) : null;

    if (closestBlock) {
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].el === closestBlock) {
          firstForBlock = i;
          blockEl = closestBlock;
          textMap = items[i].textMap;
          break;
        }
      }
    }

    if (firstForBlock === -1) {
      for (let i = 0; i < items.length; i += 1) {
        const el = items[i].el;
        if (!el) continue;
        try {
          if (el.contains(range.startContainer)) {
            firstForBlock = i;
            blockEl = el;
            textMap = items[i].textMap;
            break;
          }
          if (range.comparePoint(el, 0) >= 0) {
            return i;
          }
        } catch {
          // ignore cross-tree nodes
        }
      }
    }

    if (firstForBlock === -1 || !blockEl || !textMap) return -1;

    const selOffset = getNormalizedOffsetForDomPoint(
      blockEl,
      textMap,
      range.startContainer,
      range.startOffset
    );
    if (selOffset >= 0) {
      for (let i = firstForBlock; i < items.length && items[i].el === blockEl; i += 1) {
        if (selOffset >= items[i].startOffset && selOffset <= items[i].endOffset) {
          return i;
        }
      }
      for (let i = firstForBlock; i < items.length && items[i].el === blockEl; i += 1) {
        if (items[i].startOffset >= selOffset) {
          return i;
        }
      }
    }
    return firstForBlock;
  }

  async function startSmartRead(fallbackSelectionText) {
    await loadSettings();
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || String(fallbackSelectionText || '').trim();
    if (!selectedText) {
      return startPage(0);
    }

    items = extractPageBlocks();
    if (items.length && sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const idx = findSentenceIndexForSelection(sel.getRangeAt(0));
      if (idx >= 0) {
        currentIndex = idx;
        ensureBar();
        speakCurrent();
        return;
      }
    }

    return startSelection(selectedText);
  }

  async function startSelection(fallbackText) {
    await loadSettings();
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || String(fallbackText || '').trim();
    if (!selectedText) return startPage(0);

    let selItems = [];
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const ancestor =
        range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement;
      if (ancestor) {
        const textMap = buildNormalizedTextMap(ancestor);
        const normSel = selectedText.replace(/\\s+/g, ' ').trim();
        const foundAt = textMap.text.indexOf(normSel);
        if (foundAt >= 0) {
          selItems = splitIntoNaturalSentences(normSel).map((s) => ({
            text: s.text,
            el: ancestor,
            textMap,
            startOffset: foundAt + s.start,
            endOffset: foundAt + s.end,
            words: s.words,
          }));
        }
      }
    }

    if (!selItems.length) {
      selItems = splitIntoNaturalSentences(selectedText).map((s) => ({
        text: s.text,
        el: null,
        textMap: null,
        startOffset: 0,
        endOffset: 0,
        words: s.words,
      }));
    }

    items = selItems;
    currentIndex = 0;
    ensureBar();
    speakCurrent();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'CADENCE_READ_PAGE') startPage(0);
    if (msg?.type === 'CADENCE_SMART_READ') startSmartRead(msg.selectionText);
    if (msg?.type === 'CADENCE_READ_SELECTION') startSelection();
    if (msg?.type === 'CADENCE_TOGGLE') togglePlayPause();
    if (msg?.type === 'CADENCE_STOP') stopAndClose();
    if (msg?.type === 'CADENCE_MESM_EVENT') {
      if (msg.token !== runToken || state !== 'playing') return;
      const item = items[currentIndex];
      if (msg.event === 'progress' && item && msg.duration > 0) {
        const idx = findWordIndexAtProgress(currentStops, msg.currentTime / msg.duration);
        updateWordHighlight(item, idx);
      } else if (msg.event === 'ended') {
        advanceToNext(msg.token);
      } else if (msg.event === 'error' && item) {
        speakBrowserItem(item, msg.token);
      }
    }
    if (msg?.type === 'CADENCE_SETTINGS_UPDATED') {
      config = { ...config, ...msg.settings };
      ensureHighlightStyles();
      syncBar();
      populateVoiceSelect();
      if (items[currentIndex] && state !== 'idle') {
        applyHighlight(items[currentIndex], currentWordIndex, false);
      }
      if (
        state === 'playing' &&
        (msg.settings.engineMode !== undefined ||
          msg.settings.mesmModel !== undefined ||
          msg.settings.voiceURI !== undefined ||
          msg.settings.rate !== undefined ||
          msg.settings.pitch !== undefined)
      ) {
        speakCurrent();
      }
    }
  });

  document.addEventListener('pointermove', handlePointerMove, true);
  document.addEventListener('click', handleDocumentClick, true);
  window.speechSynthesis.addEventListener('voiceschanged', populateVoiceSelect);
})();
`;

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Cadence</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header>
      <div class="brand">
        <img src="icons/icon48.png" alt="" class="logo" width="22" height="22" />
        <h1>Cadence</h1>
      </div>
      <span class="sub">mesm-tts · Offline</span>
    </header>

    <div class="actions">
      <button id="read-page" class="primary">Read full page</button>
      <button id="read-selection">Read selection</button>
    </div>

    <button id="open-pdf" type="button" class="pdf-btn">Open PDF reader (local or tab)</button>

    <div class="field">
      <label>Voice engine</label>
      <div class="seg" role="group" aria-label="Voice engine">
        <button id="engine-mesm" type="button" class="seg-btn active">mesm-tts</button>
        <button id="engine-browser" type="button" class="seg-btn">Browser</button>
      </div>
    </div>

    <div class="field" id="mesm-wrap">
      <label for="mesm-model">mesm-tts model (local WebAssembly)</label>
      <select id="mesm-model">
        <option value="v59_hq">Heart v5.9 HQ (1.06 MB)</option>
        <option value="v59_turbo">Heart v5.9 Turbo (0.66 MB · Fastest)</option>
      </select>
      <p class="hint">Bundled directly inside the extension. Works 100% offline with zero server needed.</p>
    </div>

    <div class="field hidden" id="browser-wrap">
      <label for="voice">Browser voice (natural ranked first)</label>
      <select id="voice"></select>
    </div>

    <div class="field">
      <div class="row">
        <label for="rate">Reading speed</label>
        <span id="rate-val" class="mono">1.0×</span>
      </div>
      <input id="rate" type="range" min="0.5" max="3" step="0.05" />
    </div>

    <div class="field" id="pitch-wrap">
      <div class="row">
        <label for="pitch">Pitch (Browser mode)</label>
        <span id="pitch-val" class="mono">0.98</span>
      </div>
      <input id="pitch" type="range" min="0.7" max="1.3" step="0.02" />
    </div>

    <div class="field row-2">
      <div>
        <label for="highlight-mode">Highlighter style</label>
        <select id="highlight-mode">
          <option value="sentence-and-word">Sentence &amp; Word</option>
          <option value="sentence">Sentence only</option>
          <option value="word">Word only</option>
          <option value="underline">Underline</option>
        </select>
      </div>
      <div>
        <label for="highlight">Highlight color</label>
        <select id="highlight">
          <option value="amber">Warm Amber</option>
          <option value="blue">Cobalt Sky</option>
          <option value="mint">Sage Mint</option>
          <option value="lavender">Soft Violet</option>
        </select>
      </div>
    </div>

    <label class="toggle">
      <input id="click-to-read" type="checkbox" />
      <span>Click any paragraph to read from there</span>
    </label>

    <label class="toggle">
      <input id="autoscroll" type="checkbox" />
      <span>Auto-scroll while reading</span>
    </label>

    <footer>
      <span>Shortcut: Alt+Shift+R</span>
      <button id="test-voice" class="link-btn">Test voice</button>
    </footer>

    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `* {
  box-sizing: border-box;
}
html {
  color-scheme: dark;
}
body {
  width: 300px;
  margin: 0;
  padding: 16px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: #0b1120;
  color: #f1f5f9;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.logo {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: block;
}
h1 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: #f8fafc;
}
.sub {
  font-size: 11px;
  color: #94a3b8;
}
.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}
.pdf-btn {
  width: 100%;
  height: 32px;
  margin-bottom: 14px;
  background: #111827;
  border: 1px dashed #334155;
  color: #cbd5e1;
  font-size: 11px;
}
.pdf-btn:hover {
  background: #1e293b;
  color: #f8fafc;
}
button {
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid #334155;
  background: #1e293b;
  color: #f1f5f9;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
button:hover {
  background: #273549;
}
button.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
}
button.primary:hover {
  background: #3b82f6;
}
.field {
  margin-bottom: 12px;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
  margin-bottom: 4px;
}
select,
input[type="range"] {
  width: 100%;
}
select {
  height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid #334155;
  background: #111827;
  color: #f1f5f9;
  font-size: 12px;
}
input[type="range"],
input[type="checkbox"] {
  accent-color: #3b82f6;
}
.mono {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 600;
  color: #60a5fa;
}
.row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
  font-size: 12px;
  color: #cbd5e1;
}
.toggle:last-of-type {
  margin-bottom: 14px;
}
.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: #111827;
  border: 1px solid #1e293b;
}
.seg-btn {
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  font-size: 11px;
  font-weight: 600;
}
.seg-btn.active {
  background: #2563eb;
  color: #ffffff;
}
.hint {
  margin: 4px 0 0;
  font-size: 10px;
  line-height: 1.35;
  color: #94a3b8;
}
.hidden {
  display: none;
}
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 10px;
  border-top: 1px solid #1e293b;
  font-size: 11px;
  color: #94a3b8;
}
.link-btn {
  height: auto;
  padding: 2px 6px;
  border: none;
  background: transparent;
  color: #60a5fa;
  font-size: 11px;
}
`;

  const popupJs = `const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};
const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;
const ENHANCED_RE = /enhanced|premium|google uk english female|google us english|google|samantha|daniel|moira|tessa|karen/i;
const ROBOTIC_RE = /microsoft david|microsoft zira|microsoft mark|microsoft richard|microsoft linda|espeak|festival|compact|zarvox|fred|albert|ralph|bruce/i;

const engineMesmBtn = document.getElementById('engine-mesm');
const engineBrowserBtn = document.getElementById('engine-browser');
const mesmWrap = document.getElementById('mesm-wrap');
const browserWrap = document.getElementById('browser-wrap');
const mesmModelEl = document.getElementById('mesm-model');
const voiceEl = document.getElementById('voice');
const rateEl = document.getElementById('rate');
const rateVal = document.getElementById('rate-val');
const pitchEl = document.getElementById('pitch');
const pitchVal = document.getElementById('pitch-val');
const highlightModeEl = document.getElementById('highlight-mode');
const highlightEl = document.getElementById('highlight');
const clickToReadEl = document.getElementById('click-to-read');
const autoScrollEl = document.getElementById('autoscroll');

let current = { ...DEFAULT_CONFIG };

function formatRate(val) {
  return Number(val).toFixed(2).replace(/\\.00$/, '') + '×';
}

function voiceScore(v) {
  const s = v.name + ' ' + v.voiceURI;
  if (ROBOTIC_RE.test(s)) return 1;
  if (NATURAL_RE.test(s)) return 120;
  if (/google uk english female/i.test(s)) return 95;
  if (ENHANCED_RE.test(s)) return 75;
  return 20;
}

function syncEngineUI() {
  const isMesm = current.engineMode === 'mesm';
  engineMesmBtn.classList.toggle('active', isMesm);
  engineBrowserBtn.classList.toggle('active', !isMesm);
  mesmWrap.classList.toggle('hidden', !isMesm);
  browserWrap.classList.toggle('hidden', isMesm);
}

function populateVoices() {
  const raw = window.speechSynthesis.getVoices() || [];
  const sorted = raw.slice().sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
  voiceEl.innerHTML = '';
  sorted.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = v.name + (NATURAL_RE.test(v.name) ? ' (Natural)' : '');
    if (v.voiceURI === current.voiceURI) opt.selected = true;
    voiceEl.appendChild(opt);
  });
}

function isPdfUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const u = new URL(rawUrl);
    if (u.pathname.toLowerCase().endsWith('.pdf')) return true;
    if (u.href.toLowerCase().includes('application/pdf')) return true;
    if (/^\\/pdf(\\/|$)/i.test(u.pathname) && u.searchParams.has('file')) return true;
  } catch {
    return /\\.pdf($|[?#])/i.test(rawUrl);
  }
  return false;
}

async function notifyActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  if (payload?.type === 'CADENCE_READ_PAGE' && isPdfUrl(tab.url)) {
    chrome.runtime.sendMessage({ type: 'CADENCE_OPEN_PDF_READER', src: tab.url, tabId: tab.id });
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, payload);
  } catch {
    try {
      await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
      await chrome.tabs.sendMessage(tab.id, payload);
    } catch {
      if (payload?.type === 'CADENCE_READ_PAGE') {
        chrome.runtime.sendMessage({ type: 'CADENCE_OPEN_PDF_READER', src: tab.url || '', tabId: tab.id });
      }
    }
  }
}

function save(partial) {
  current = { ...current, ...partial };
  chrome.storage.sync.set(partial);
  notifyActiveTab({ type: 'CADENCE_SETTINGS_UPDATED', settings: partial });
}

chrome.storage.sync.get(DEFAULT_CONFIG, (saved) => {
  current = { ...DEFAULT_CONFIG, ...saved };
  mesmModelEl.value = current.mesmModel || 'v59_hq';
  rateEl.value = current.rate;
  rateVal.textContent = formatRate(current.rate);
  pitchEl.value = current.pitch;
  pitchVal.textContent = Number(current.pitch).toFixed(2).replace(/\\.00$/, '');
  highlightModeEl.value = current.highlightMode || 'sentence-and-word';
  highlightEl.value = current.highlightColor || 'amber';
  clickToReadEl.checked = current.clickToRead !== false;
  autoScrollEl.checked = Boolean(current.autoScroll);
  syncEngineUI();
  populateVoices();
});

window.speechSynthesis.addEventListener('voiceschanged', populateVoices);

engineMesmBtn.addEventListener('click', () => {
  save({ engineMode: 'mesm' });
  syncEngineUI();
});
engineBrowserBtn.addEventListener('click', () => {
  save({ engineMode: 'browser' });
  syncEngineUI();
});
mesmModelEl.addEventListener('change', () => save({ mesmModel: mesmModelEl.value }));
voiceEl.addEventListener('change', () => save({ voiceURI: voiceEl.value }));
rateEl.addEventListener('input', () => {
  rateVal.textContent = formatRate(rateEl.value);
  save({ rate: Number(rateEl.value) });
});
pitchEl.addEventListener('input', () => {
  pitchVal.textContent = Number(pitchEl.value).toFixed(2).replace(/\\.00$/, '');
  save({ pitch: Number(pitchEl.value) });
});
highlightModeEl.addEventListener('change', () => save({ highlightMode: highlightModeEl.value }));
highlightEl.addEventListener('change', () => save({ highlightColor: highlightEl.value }));
clickToReadEl.addEventListener('change', () => save({ clickToRead: clickToReadEl.checked }));
autoScrollEl.addEventListener('change', () => save({ autoScroll: autoScrollEl.checked }));

document.getElementById('read-page').addEventListener('click', () => {
  notifyActiveTab({ type: 'CADENCE_READ_PAGE' });
  window.close();
});

document.getElementById('read-selection').addEventListener('click', () => {
  notifyActiveTab({ type: 'CADENCE_READ_SELECTION' });
  window.close();
});

document.getElementById('open-pdf').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isPdf = Boolean(tab?.url && isPdfUrl(tab.url));
  chrome.runtime.sendMessage({
    type: 'CADENCE_OPEN_PDF_READER',
    src: isPdf ? tab.url : '',
    tabId: isPdf ? tab.id : undefined,
  });
  window.close();
});

document.getElementById('test-voice').addEventListener('click', () => {
  if (current.engineMode === 'mesm') {
    chrome.runtime.sendMessage({
      type: 'CADENCE_MESM_CMD',
      cmd: 'MESM_PREVIEW',
      text: 'The difference lives in tiny pauses and clear pacing.',
      model: current.mesmModel || 'v59_hq',
      speed: Number(current.rate) || 1.0,
      volume: Math.max(0, Math.min(1, Number(current.volume ?? 1))),
    }).catch(() => {});
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance('The difference lives in tiny pauses and clear pacing.');
  const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === current.voiceURI);
  if (match) u.voice = match;
  u.rate = current.rate;
  u.pitch = current.pitch;
  window.speechSynthesis.speak(u);
});
`;

  const readmeMd = `# Cadence - Free Read Aloud Chrome Extension

Manifest V3 Chrome extension with **mesm-tts** (Heart v5.9 HQ & Turbo WebAssembly, bundled in \`mesm/\`) running **100% offline** inside Chrome, plus click-to-read paragraph jumping, sentence + word highlighting, and Browser voice fallback.

## Features

- **Offline mesm-tts**: Runs locally in an MV3 offscreen document using pure WebAssembly (no GPU, no server, no API key, works even on strict-CSP sites like Gmail and GitHub).
- **PDF reading (offline)**: Includes a real canvas-rendered PDF viewer powered by bundled \`pdf.js\` (\`pdfjs/\`) with highlights drawn right over the PDF page. Right-click or press **Alt+Shift+R** on any PDF tab, or click **Open PDF reader** in the popup for local \`.pdf\` files.
- **Click to read**: Hover and click any paragraph or sentence while the floating bar is open, or highlight text and right-click -> **Read aloud with Cadence** to start from there (with nothing selected, it starts from the first paragraph).
- **Sentence & word highlighter**: Live CSS Custom Highlight API highlighting synced to mesm-tts audio and Browser speech boundaries.

## Quick Install (Chrome, Edge, Brave, Arc)

1. Unzip this folder somewhere permanent (for example, \`Documents/cadence-extension\`).
2. Open \`chrome://extensions\` in your browser address bar.
3. Toggle **Developer mode** ON (top-right corner).
4. Click **Load unpacked** and select the extracted folder that directly contains \`manifest.json\`.
5. Pin **Cadence** to your toolbar and press **Alt+Shift+R** on any article to listen.
`;

  const { pdfReaderHtml, pdfReaderCss, pdfReaderJs } = buildPdfReaderAssets(defaultConfig);

  return [
    {
      path: 'manifest.json',
      language: 'json',
      description: 'Manifest V3 config with offscreen permission and wasm-unsafe-eval CSP for offline mesm-tts.',
      content: manifestJson,
    },
    {
      path: 'offscreen.html',
      language: 'html',
      description: 'Hidden MV3 offscreen document hosting the mesm-tts WebAssembly engine.',
      content: offscreenHtml,
    },
    {
      path: 'offscreen.js',
      language: 'javascript',
      description: 'Runs bundled mesm-tts locally, plays WAV audio CSP-safely, and streams word-sync progress.',
      content: offscreenJs,
    },
    {
      path: 'background.js',
      language: 'javascript',
      description: 'Service worker managing offscreen mesm-tts audio, context menus, and Alt+Shift+R.',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      description: 'Click-to-read jumping, sentence/word CSS highlighter, mesm-tts relay, and Browser fallback.',
      content: contentJs,
    },
    {
      path: 'content.css',
      language: 'css',
      description: 'Dark-mode floating bar, click-to-read hover indicator, and fallback highlight styles.',
      content: contentCss,
    },
    {
      path: 'popup.html',
      language: 'html',
      description: 'Toolbar popup with mesm-tts/Browser switch, HQ/Turbo selector, highlighter, and click-to-read.',
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      description: 'Dark-mode styling for the extension popup.',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      description: 'Handles offline mesm-tts model switching, highlight preferences, and chrome.storage.sync.',
      content: popupJs,
    },
    {
      path: 'pdf-reader.html',
      language: 'html',
      description: 'Dedicated offline PDF reader page with page jump, drag-and-drop, and playback bar.',
      content: pdfReaderHtml,
    },
    {
      path: 'pdf-reader.css',
      language: 'css',
      description: 'Dark-mode styling and sentence/word highlight themes for the PDF reader.',
      content: pdfReaderCss,
    },
    {
      path: 'pdf-reader.js',
      language: 'javascript',
      description: 'Renders real PDF pages with pdf.js, draws word/sentence highlights directly over pages, and plays via mesm-tts.',
      content: pdfReaderJs,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Quick install instructions for loading the unpacked extension.',
      content: readmeMd,
    },
  ];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function generateIconBlob(size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Could not create canvas context for icon'));
      return;
    }

    const s = size / 128;
    ctx.save();
    ctx.scale(s, s);

    // Deep obsidian-navy squircle background
    drawRoundedRect(ctx, 4, 4, 120, 120, 30);
    const bgGrad = ctx.createLinearGradient(16, 8, 112, 120);
    bgGrad.addColorStop(0, '#172038');
    bgGrad.addColorStop(0.55, '#0C1324');
    bgGrad.addColorStop(1, '#070B14');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Soft top-left electric sky ambient sheen
    drawRoundedRect(ctx, 4, 4, 120, 120, 30);
    const topGlow = ctx.createRadialGradient(41, 23, 0, 41, 23, 84);
    topGlow.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    topGlow.addColorStop(1, 'rgba(12, 19, 36, 0)');
    ctx.fillStyle = topGlow;
    ctx.fill();

    // Specular inner border rim
    drawRoundedRect(ctx, 5, 5, 118, 118, 29);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Warm amber reading-pulse halo
    const dotGlow = ctx.createRadialGradient(67, 64, 0, 67, 64, 24);
    dotGlow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
    dotGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = dotGlow;
    ctx.beginPath();
    ctx.arc(67, 64, 24, 0, Math.PI * 2);
    ctx.fill();

    // Bold Soundwave-C arc (white -> ice cyan)
    const cGrad = ctx.createLinearGradient(28, 30, 86, 98);
    cGrad.addColorStop(0, '#F8FAFC');
    cGrad.addColorStop(0.65, '#BAE6FD');
    cGrad.addColorStop(1, '#38BDF8');
    ctx.strokeStyle = cGrad;
    ctx.lineWidth = size <= 20 ? 17 : 14.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(61, 64, 30, Math.atan2(21.5, 20), Math.atan2(-21.5, 20), false);
    ctx.stroke();

    // Outer acoustic wave crest (electric sky -> soft indigo)
    const waveGrad = ctx.createLinearGradient(88, 40, 100, 88);
    waveGrad.addColorStop(0, 'rgba(56, 189, 248, 0.92)');
    waveGrad.addColorStop(1, 'rgba(129, 140, 248, 0.62)');
    ctx.strokeStyle = waveGrad;
    ctx.lineWidth = size <= 20 ? 9.5 : 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(66, 64, 34, -0.56, 0.56, false);
    ctx.stroke();

    // Glowing amber highlight pulse dot
    const dotGrad = ctx.createLinearGradient(60, 54, 78, 74);
    dotGrad.addColorStop(0, '#FDE047');
    dotGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = dotGrad;
    ctx.beginPath();
    ctx.arc(67, 64, size <= 20 ? 12 : 10.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG icon'));
    }, 'image/png');
  });
}

export async function downloadExtensionZip(settings: ReaderSettings): Promise<void> {
  const zip = new JSZip();

  const files = buildExtensionFiles(settings);
  files.forEach((file) => {
    zip.file(file.path, file.content);
  });

  // Bundle the local mesm-tts Heart v5.9 WebAssembly runtime & models so the extension works 100% offline
  const mesmFolder = zip.folder('mesm');
  if (mesmFolder) {
    const mesmAssets = await Promise.all(
      MESM_BUNDLE_FILES.map(async (relPath) => {
        const res = await fetch(`/mesm-tts/v5/${relPath}`);
        if (!res.ok) {
          throw new Error(`Failed to bundle mesm-tts asset: ${relPath}`);
        }
        return { relPath, data: await res.arrayBuffer() };
      })
    );
    mesmAssets.forEach(({ relPath, data }) => {
      mesmFolder.file(relPath, data);
    });
  }

  // Bundle the local pdfjs-dist runtime & worker so PDF reading works 100% offline
  const pdfjsFolder = zip.folder('pdfjs');
  if (pdfjsFolder) {
    const pdfAssets = await Promise.all(
      PDF_BUNDLE_FILES.map(async (relPath) => {
        const res = await fetch(`/pdfjs/${relPath}`);
        if (!res.ok) {
          throw new Error(`Failed to bundle pdf.js asset: ${relPath}`);
        }
        return { relPath, data: await res.arrayBuffer() };
      })
    );
    pdfAssets.forEach(({ relPath, data }) => {
      pdfjsFolder.file(relPath, data);
    });
  }

  const iconsFolder = zip.folder('icons');
  if (iconsFolder) {
    const sizes = [16, 32, 48, 128];
    const buffers = await Promise.all(
      sizes.map(async (s) => {
        const blob = await generateIconBlob(s);
        return blob.arrayBuffer();
      })
    );
    sizes.forEach((size, idx) => {
      iconsFolder.file(`icon${size}.png`, buffers[idx]);
    });
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cadence-read-aloud-extension.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
