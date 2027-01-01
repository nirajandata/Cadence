export function buildPdfReaderAssets(defaultConfig: Record<string, unknown>) {
  const pdfReaderHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/png" href="icons/icon48.png" />
    <title>Cadence — PDF Reader</title>
    <link rel="stylesheet" href="pdf-reader.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand">
        <img src="icons/icon48.png" alt="" class="logo" width="24" height="24" />
        <span class="brand-name">Cadence</span>
        <span id="doc-title-bar" class="brand-sub">PDF Reader</span>
      </div>

      <div class="controls">
        <button id="prev-btn" type="button" title="Previous sentence (Left arrow)">◀</button>
        <button id="play-btn" type="button" class="primary" title="Play / Pause (Space)">Read aloud</button>
        <button id="next-btn" type="button" title="Next sentence (Right arrow)">▶</button>
        <button id="stop-btn" type="button" title="Stop (Esc)">■</button>

        <span class="divider"></span>

        <button id="slower-btn" type="button" title="Slower">−</button>
        <span id="rate-label" class="mono">1×</span>
        <button id="faster-btn" type="button" title="Faster">+</button>

        <select id="engine-select" aria-label="Voice engine">
          <option value="mesm">mesm-tts</option>
          <option value="browser">Browser</option>
        </select>
        <select id="voice-select" aria-label="Voice or model"></select>

        <span class="divider"></span>

        <button id="zoom-out-btn" type="button" class="hidden" title="Zoom out">−</button>
        <span id="zoom-label" class="mono hidden">100%</span>
        <button id="zoom-in-btn" type="button" class="hidden" title="Zoom in">+</button>

        <select id="page-jump" aria-label="Jump to page" class="hidden"></select>
        <span id="progress-label" class="mono muted">0/0</span>

        <label class="file-btn">
          <input id="file-input" type="file" accept=".pdf,application/pdf" hidden />
          Open PDF
        </label>
      </div>
    </header>

    <main id="drop-zone" class="container">
      <div id="banner" class="banner hidden"></div>

      <section id="empty-state" class="empty">
        <div class="empty-card">
          <h1>Open a PDF to read aloud</h1>
          <p id="empty-desc">
            Renders your real PDF pages with click-to-read and live word highlighting drawn directly over the page — powered offline by <strong>mesm-tts</strong> (Heart v5.9) or Browser voices.
          </p>
          <button id="choose-btn" type="button" class="primary lg">Choose PDF file</button>
          <p class="hint">Or drag and drop a .pdf file anywhere on this page.</p>
        </div>
      </section>

      <section id="loading-state" class="empty hidden">
        <div class="empty-card">
          <h2>Opening PDF…</h2>
          <p id="loading-detail" class="muted">Rendering pages and indexing sentences.</p>
        </div>
      </section>

      <div id="pdf-viewer" class="pdf-viewer hidden"></div>
    </main>

    <script type="module" src="pdf-reader.js"></script>
  </body>
</html>
`;

  const pdfReaderCss = `* {
  box-sizing: border-box;
}
html {
  color-scheme: dark;
}
body {
  margin: 0;
  min-height: 100vh;
  background: #0b1120;
  color: #e2e8f0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.hidden {
  display: none !important;
}
.mono {
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}
.muted {
  color: #94a3b8;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 18px;
  background: rgba(11, 17, 32, 0.96);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid #1e293b;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.logo {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  flex-shrink: 0;
  display: block;
}
.brand-name {
  font-weight: 700;
  font-size: 15px;
  color: #f8fafc;
}
.brand-sub {
  font-size: 12px;
  color: #94a3b8;
  padding-left: 8px;
  border-left: 1px solid #334155;
  max-width: 220px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.divider {
  width: 1px;
  height: 20px;
  background: #334155;
  margin: 0 3px;
}
button,
.file-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  background: #1e293b;
  border: 1px solid #334155;
  transition: background 140ms ease;
}
button:hover,
.file-btn:hover {
  background: #273549;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
  padding: 0 13px;
}
button.primary:hover {
  background: #3b82f6;
}
button.lg {
  height: 40px;
  padding: 0 20px;
  font-size: 13px;
}
select {
  height: 30px;
  max-width: 160px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid #334155;
  background: #0f172a;
  color: #f1f5f9;
  font-size: 12px;
}

.container {
  min-height: calc(100vh - 54px);
  padding: 20px 16px 64px;
}
.container.dragging {
  outline: 2px dashed #3b82f6;
  outline-offset: -10px;
  background: rgba(37, 99, 235, 0.06);
}

.banner {
  max-width: 680px;
  margin: 0 auto 18px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(180, 83, 9, 0.18);
  border: 1px solid rgba(245, 158, 11, 0.4);
  color: #fde68a;
  font-size: 13px;
  line-height: 1.45;
}

.empty {
  display: flex;
  justify-content: center;
  padding-top: 56px;
}
.empty-card {
  max-width: 480px;
  width: 100%;
  text-align: center;
  padding: 36px 28px;
  border-radius: 16px;
  background: #0f172a;
  border: 1px solid #1e293b;
}
.empty-card h1,
.empty-card h2 {
  margin: 0 0 10px;
  font-size: 22px;
  color: #f8fafc;
}
.empty-card p {
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.55;
  color: #94a3b8;
}
.empty-card .hint {
  margin: 14px 0 0;
  font-size: 12px;
  color: #64748b;
}

.pdf-viewer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  overflow-x: auto;
}
.pdf-page-shell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  scroll-margin-top: 72px;
}
.pdf-page-wrap {
  position: relative;
  background: #ffffff;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
  user-select: none;
}
.pdf-page-wrap.hovering {
  cursor: pointer;
}
.pdf-page-wrap canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.pdf-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.pdf-hover-rect {
  position: absolute;
  border-radius: 2px;
  background: rgba(59, 130, 246, 0.12);
  outline: 1px dashed rgba(59, 130, 246, 0.5);
}
.pdf-hl-rect {
  position: absolute;
  border-radius: 2px;
  mix-blend-mode: multiply;
}
.pdf-ul-rect {
  position: absolute;
  border-bottom: 2.5px solid #f59e0b;
}
.pdf-page-caption {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #64748b;
}
`;

  const pdfReaderJs = `// Cadence offline visual PDF Viewer powered by bundled pdfjs-dist + mesm-tts offscreen engine
import * as pdfjsLib from './pdfjs/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('pdfjs/pdf.worker.min.mjs');

const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};

const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;
const ENHANCED_RE = /enhanced|premium|google uk english female|google uk english|google us english|google|samantha|daniel|moira|tessa|karen/i;
const ROBOTIC_RE = /microsoft david|microsoft zira|microsoft mark|microsoft richard|microsoft linda|espeak|festival|compact|zarvox|fred|albert|ralph|bruce/i;
const ABBREV_RE = /^(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|fig|no|vol|eq|al|e\\.g|i\\.e)\\.$/i;

const COLOR_STYLES = {
  amber: { sentenceBg: 'rgba(250, 204, 21, 0.28)', wordBg: 'rgba(245, 158, 11, 0.56)', underline: '#f59e0b' },
  blue: { sentenceBg: 'rgba(59, 130, 246, 0.26)', wordBg: 'rgba(37, 99, 235, 0.52)', underline: '#3b82f6' },
  mint: { sentenceBg: 'rgba(16, 185, 129, 0.24)', wordBg: 'rgba(5, 150, 105, 0.48)', underline: '#10b981' },
  lavender: { sentenceBg: 'rgba(139, 92, 246, 0.26)', wordBg: 'rgba(124, 58, 237, 0.52)', underline: '#8b5cf6' },
};

const docTitleBar = document.getElementById('doc-title-bar');
const prevBtn = document.getElementById('prev-btn');
const playBtn = document.getElementById('play-btn');
const nextBtn = document.getElementById('next-btn');
const stopBtn = document.getElementById('stop-btn');
const slowerBtn = document.getElementById('slower-btn');
const fasterBtn = document.getElementById('faster-btn');
const rateLabel = document.getElementById('rate-label');
const engineSelect = document.getElementById('engine-select');
const voiceSelect = document.getElementById('voice-select');
const zoomOutBtn = document.getElementById('zoom-out-btn');
const zoomLabel = document.getElementById('zoom-label');
const zoomInBtn = document.getElementById('zoom-in-btn');
const pageJump = document.getElementById('page-jump');
const progressLabel = document.getElementById('progress-label');
const fileInput = document.getElementById('file-input');
const chooseBtn = document.getElementById('choose-btn');
const dropZone = document.getElementById('drop-zone');
const bannerEl = document.getElementById('banner');
const emptyState = document.getElementById('empty-state');
const emptyDesc = document.getElementById('empty-desc');
const loadingState = document.getElementById('loading-state');
const loadingDetail = document.getElementById('loading-detail');
const pdfViewer = document.getElementById('pdf-viewer');

let config = { ...DEFAULT_CONFIG };
let pdfDoc = null;
let pageLayouts = [];
let pageEls = new Map();
let pageSentencesMap = new Map();
let pageRenderTasks = new Map();
let pageRenderedScale = new Map();
let observer = null;
let zoom = 1.0;
let fitScale = 1.15;

let sentences = [];
let currentIndex = 0;
let currentWordIndex = -1;
let currentStops = [];
let state = 'idle';
let runToken = 0;
let browserWordTimer = null;
let browserWordStartTimer = null;
let lastHighlightedPage = null;

function showBanner(msg) {
  if (!msg) {
    bannerEl.classList.add('hidden');
    bannerEl.textContent = '';
    return;
  }
  bannerEl.textContent = msg;
  bannerEl.classList.remove('hidden');
}

function formatRate(val) {
  return Number(val).toFixed(2).replace(/\\.00$/, '') + '×';
}

function charWidthWeight(ch) {
  if (ch === ' ') return 0.52;
  if (/[iljtfr.,:;!'|\`()\\[\\]]/.test(ch)) return 0.55;
  if (/[mwMW@%#]/.test(ch)) return 1.38;
  if (/[A-Z]/.test(ch)) return 1.12;
  return 1.0;
}

function isSentenceEnd(word) {
  if (!/[.!?]["'”’)\\]]*$/.test(word)) return false;
  if (ABBREV_RE.test(word)) return false;
  if (/^[A-Z]\\.$/.test(word)) return false;
  return true;
}

function mergeLineRects(words) {
  if (!words.length) return [];
  const groups = [];
  for (const w of words) {
    const r = w.rect;
    const prev = groups[groups.length - 1];
    if (prev) {
      const ref = prev[prev.length - 1];
      const sameLine = Math.abs(r.y - ref.y) < Math.max(0.008, Math.min(r.h, ref.h) * 0.55);
      const closeX = r.x >= ref.x - 0.01 && r.x - (ref.x + ref.w) < 0.08;
      if (sameLine && closeX) {
        prev.push(r);
        continue;
      }
    }
    groups.push([r]);
  }
  return groups.map((g) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of g) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    return {
      x: Math.max(0, minX - 0.002),
      y: Math.max(0, minY - 0.001),
      w: Math.min(1, maxX - minX + 0.004),
      h: Math.min(1, maxY - minY + 0.002),
    };
  });
}

function buildPageSentences(items, pageNumber, vpW, vpH, vpTransform, startIndex) {
  const safeW = Math.max(1, vpW);
  const safeH = Math.max(1, vpH);
  const rawWords = [];

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : '';
    if (!str.trim() || !Array.isArray(item.transform)) continue;

    const tx = pdfjsLib.Util.transform(vpTransform, item.transform);
    const fontH = Math.hypot(tx[2], tx[3]) || Math.abs(item.height || 12) || 12;
    const itemW = Math.max(2, Math.abs(item.width || str.length * fontH * 0.5));
    const itemLeft = tx[4];
    const itemTop = tx[5] - fontH * 0.86;
    const itemH = fontH * 1.16;

    const cum = [0];
    let totalW = 0;
    for (let i = 0; i < str.length; i += 1) {
      totalW += charWidthWeight(str[i]);
      cum.push(totalW);
    }
    const normTotal = totalW || 1;

    const re = /\\S+/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      const word = m[0];
      const sFrac = cum[m.index] / normTotal;
      const eFrac = cum[m.index + word.length] / normTotal;
      const x = itemLeft + sFrac * itemW;
      const w = Math.max(2, (eFrac - sFrac) * itemW);

      rawWords.push({
        word,
        rect: {
          x: Math.max(0, Math.min(1, x / safeW)),
          y: Math.max(0, Math.min(1, itemTop / safeH)),
          w: Math.max(0.002, Math.min(1, w / safeW)),
          h: Math.max(0.006, Math.min(1, itemH / safeH)),
        },
        baselineY: tx[5],
        fontH,
      });
    }
  }

  if (!rawWords.length) return [];

  const lineGaps = [];
  for (let i = 1; i < rawWords.length; i += 1) {
    const dy = Math.abs(rawWords[i].baselineY - rawWords[i - 1].baselineY);
    if (dy > 4 && dy < 60) lineGaps.push(dy);
  }
  lineGaps.sort((a, b) => a - b);
  const typicalGap = lineGaps.length ? lineGaps[Math.floor((lineGaps.length - 1) * 0.25)] : 14;
  const breakGap = Math.max(typicalGap * 1.65, 22);

  const out = [];
  let buf = [];
  const flush = () => {
    if (!buf.length) return;
    const text = buf.map((b) => b.word).join(' ').replace(/\\s+/g, ' ').trim();
    if (text) {
      const wordStarts = [];
      let cursor = 0;
      buf.forEach((b) => {
        wordStarts.push(cursor);
        cursor += b.word.length + 1;
      });
      out.push({
        index: startIndex + out.length,
        pageNumber,
        text,
        words: buf,
        wordStarts,
        lineRects: mergeLineRects(buf),
      });
    }
    buf = [];
  };

  for (let i = 0; i < rawWords.length; i += 1) {
    const cur = rawWords[i];
    if (i > 0) {
      const prev = rawWords[i - 1];
      const dy = Math.abs(cur.baselineY - prev.baselineY);
      const heightShift = Math.abs(cur.fontH - prev.fontH) > Math.max(3, prev.fontH * 0.26);
      const jumpedColumnUp = prev.baselineY - cur.baselineY > 40;
      if (dy > breakGap || heightShift || jumpedColumnUp) flush();
    }
    if (
      buf.length > 0 &&
      /[A-Za-z]-$/.test(buf[buf.length - 1].word) &&
      /^[a-z]/.test(cur.word) &&
      i > 0 &&
      Math.abs(cur.baselineY - rawWords[i - 1].baselineY) > 4
    ) {
      buf[buf.length - 1].word = buf[buf.length - 1].word.slice(0, -1) + cur.word;
    } else {
      buf.push({ word: cur.word, rect: cur.rect });
    }
    if (isSentenceEnd(cur.word)) flush();
  }
  flush();
  return out;
}

function hitTestSentence(pageSentences, nx, ny) {
  for (const s of pageSentences) {
    for (const r of s.lineRects) {
      if (nx >= r.x - 0.01 && nx <= r.x + r.w + 0.01 && ny >= r.y - 0.008 && ny <= r.y + r.h + 0.008) {
        return s;
      }
    }
  }
  let best = null;
  let bestDist = 0.032;
  for (const s of pageSentences) {
    for (const r of s.lineRects) {
      const dist = Math.abs(ny - (r.y + r.h / 2));
      if (dist < bestDist && nx >= r.x - 0.06 && nx <= r.x + r.w + 0.06) {
        bestDist = dist;
        best = s;
      }
    }
  }
  return best;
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

function populateVoices() {
  engineSelect.value = config.engineMode || 'mesm';
  voiceSelect.innerHTML = '';
  if (config.engineMode === 'mesm') {
    [
      { value: 'v59_hq', label: 'Heart v5.9 HQ' },
      { value: 'v59_turbo', label: 'Heart v5.9 Turbo' },
    ].forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.value;
      opt.textContent = m.label;
      if (m.value === (config.mesmModel || 'v59_hq')) opt.selected = true;
      voiceSelect.appendChild(opt);
    });
    return;
  }
  rankVoices().forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = v.name.replace(/^Microsoft\\s+/i, '').slice(0, 26) + (NATURAL_RE.test(v.name) ? ' ★' : '');
    if (v.voiceURI === config.voiceURI) opt.selected = true;
    voiceSelect.appendChild(opt);
  });
}

function syncUI() {
  rateLabel.textContent = formatRate(config.rate);
  zoomLabel.textContent = Math.round(zoom * 100) + '%';
  progressLabel.textContent = sentences.length ? (currentIndex + 1) + '/' + sentences.length : '0/0';
  playBtn.textContent = state === 'playing' ? 'Pause' : state === 'paused' ? 'Resume' : 'Read aloud';
  playBtn.disabled = sentences.length === 0;
  prevBtn.disabled = sentences.length === 0 || currentIndex <= 0;
  nextBtn.disabled = sentences.length === 0 || currentIndex >= sentences.length - 1;
  stopBtn.disabled = state === 'idle' && currentIndex === 0;
  const activeSent = sentences[currentIndex];
  if (activeSent && pageJump.options.length) {
    pageJump.value = String(activeSent.pageNumber);
  }
}

function sendMesmCmd(cmd, extra = {}) {
  chrome.runtime.sendMessage({ type: 'CADENCE_MESM_CMD', cmd, ...extra }).catch(() => {});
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

function normalizeForSpeech(text) {
  return text
    .replace(/https?:\\/\\/(?:www\\.)?([^/\\s]+)[^\\s]*/gi, '$1')
    .replace(/\\be\\.g\\.,?\\s*/gi, 'for example, ')
    .replace(/\\bi\\.e\\.,?\\s*/gi, 'that is, ')
    .replace(/\\betc\\./gi, 'et cetera')
    .replace(/\\bvs\\.\\s*/gi, 'versus ')
    .replace(/\\s*[—–]\\s*/g, ', ')
    .replace(/\\s{2,}/g, ' ')
    .trim();
}

function buildWordWeightStops(words) {
  if (!words || !words.length) return [];
  const weights = words.map((w) => {
    let wt = Math.max(1.5, w.word.length * 0.85 + 1.2);
    if (/[,;:]$/.test(w.word)) wt += 2.2;
    if (/[.!?]["'”’)]*$/.test(w.word)) wt += 3.0;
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
  const p = Math.max(0, Math.min(0.9999, progress));
  for (let i = 0; i < stops.length; i += 1) {
    if (p <= stops[i]) return i;
  }
  return stops.length - 1;
}

function clearHighlight() {
  if (lastHighlightedPage != null) {
    const entry = pageEls.get(lastHighlightedPage);
    if (entry) entry.hlLayer.innerHTML = '';
    lastHighlightedPage = null;
  }
}

function applyHighlight(idx, wordIdx, shouldScroll) {
  clearHighlight();
  const sent = sentences[idx];
  if (!sent) return;
  const entry = pageEls.get(sent.pageNumber);
  if (!entry) return;

  renderPageCanvas(sent.pageNumber);

  const palette = COLOR_STYLES[config.highlightColor] || COLOR_STYLES.amber;
  const mode = config.highlightMode || 'sentence-and-word';
  const showSentence = mode === 'sentence-and-word' || mode === 'sentence' || mode === 'underline';
  const showWord = mode === 'sentence-and-word' || mode === 'word';

  let anchor = null;
  if (showSentence) {
    sent.lineRects.forEach((r, i) => {
      const div = document.createElement('div');
      div.style.left = (r.x * 100) + '%';
      div.style.top = (r.y * 100) + '%';
      div.style.width = (r.w * 100) + '%';
      div.style.height = (r.h * 100) + '%';
      if (mode === 'underline') {
        div.className = 'pdf-ul-rect';
        div.style.borderBottomColor = palette.underline;
      } else {
        div.className = 'pdf-hl-rect';
        div.style.backgroundColor = palette.sentenceBg;
      }
      entry.hlLayer.appendChild(div);
      if (i === 0) anchor = div;
    });
  }

  if (showWord && wordIdx >= 0 && sent.words[wordIdx]) {
    const wr = sent.words[wordIdx].rect;
    const div = document.createElement('div');
    div.className = 'pdf-hl-rect';
    div.style.left = (Math.max(0, wr.x - 0.0015) * 100) + '%';
    div.style.top = (Math.max(0, wr.y - 0.001) * 100) + '%';
    div.style.width = (Math.min(1, wr.w + 0.003) * 100) + '%';
    div.style.height = (Math.min(1, wr.h + 0.002) * 100) + '%';
    div.style.backgroundColor = palette.wordBg;
    entry.hlLayer.appendChild(div);
    if (!anchor) anchor = div;
  }

  lastHighlightedPage = sent.pageNumber;

  if (shouldScroll && config.autoScroll !== false && anchor) {
    const rect = anchor.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < 84 || rect.bottom > vh - 60) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}

function advance(token) {
  if (runToken !== token || state !== 'playing') return;
  if (currentIndex + 1 < sentences.length) {
    currentIndex += 1;
    setTimeout(() => {
      if (runToken === token && state === 'playing') speakCurrent();
    }, config.pauseBetweenSentencesMs || 120);
  } else {
    stopPlayback();
  }
}

function speakBrowser(item, token) {
  stopWordTimers();
  sendMesmCmd('MESM_STOP');
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(normalizeForSpeech(item.text));
  const voices = rankVoices();
  const picked = voices.find((v) => v.voiceURI === config.voiceURI) || voices[0];
  if (picked) {
    u.voice = picked;
    u.lang = picked.lang;
  }
  u.rate = config.rate;
  u.pitch = config.pitch;
  u.volume = config.volume;

  currentWordIndex = 0;
  applyHighlight(currentIndex, 0, true);
  state = 'playing';
  syncUI();

  let boundarySeen = false;
  const wordCount = item.words.length;
  const msPerWord = Math.max(95, Math.round(60000 / (160 * Math.max(0.5, config.rate))));
  let fallbackIdx = 0;
  browserWordStartTimer = setTimeout(() => {
    if (runToken !== token || boundarySeen || state !== 'playing') return;
    browserWordTimer = setInterval(() => {
      if (runToken !== token || boundarySeen || state !== 'playing') return stopWordTimers();
      fallbackIdx += 1;
      if (fallbackIdx < wordCount) {
        currentWordIndex = fallbackIdx;
        applyHighlight(currentIndex, fallbackIdx, false);
      } else {
        stopWordTimers();
      }
    }, msPerWord);
  }, 260);

  u.onboundary = (e) => {
    if (runToken !== token) return;
    if (e.name === 'word' || typeof e.charIndex === 'number') {
      boundarySeen = true;
      stopWordTimers();
      let idx = 0;
      for (let i = 0; i < item.wordStarts.length; i += 1) {
        if (e.charIndex >= item.wordStarts[i]) idx = i;
      }
      currentWordIndex = idx;
      applyHighlight(currentIndex, idx, false);
    }
  };
  u.onend = () => {
    stopWordTimers();
    advance(token);
  };
  u.onerror = () => stopWordTimers();
  window.speechSynthesis.speak(u);
}

function speakCurrent() {
  if (!sentences.length || currentIndex >= sentences.length) {
    stopPlayback();
    return;
  }
  runToken += 1;
  const token = runToken;
  stopWordTimers();
  sendMesmCmd('MESM_STOP');
  window.speechSynthesis.cancel();
  const item = sentences[currentIndex];
  if (config.engineMode === 'mesm') {
    currentWordIndex = 0;
    currentStops = buildWordWeightStops(item.words);
    applyHighlight(currentIndex, 0, true);
    state = 'playing';
    syncUI();
    sendMesmCmd('MESM_PLAY', {
      token,
      text: normalizeForSpeech(item.text),
      model: config.mesmModel || 'v59_hq',
      speed: Number(config.rate) || 1.0,
      volume: Math.max(0, Math.min(1, Number(config.volume ?? 1))),
    });
  } else {
    speakBrowser(item, token);
  }
}

function togglePlayPause() {
  if (!sentences.length) return;
  if (state === 'playing') {
    stopWordTimers();
    if (config.engineMode === 'mesm') sendMesmCmd('MESM_PAUSE');
    else window.speechSynthesis.pause();
    state = 'paused';
    syncUI();
  } else if (state === 'paused') {
    state = 'playing';
    if (config.engineMode === 'mesm') sendMesmCmd('MESM_RESUME');
    else window.speechSynthesis.resume();
    syncUI();
  } else {
    speakCurrent();
  }
}

function stopPlayback() {
  runToken += 1;
  stopWordTimers();
  sendMesmCmd('MESM_STOP');
  window.speechSynthesis.cancel();
  state = 'idle';
  currentIndex = 0;
  currentWordIndex = -1;
  clearHighlight();
  syncUI();
}

function computeFitScale() {
  const first = pageLayouts[0];
  if (!first) return 1.15;
  const avail = Math.min(window.innerWidth - 48, 920);
  return Math.max(0.7, Math.min(1.65, avail / first.width));
}

function getEffectiveScale() {
  return fitScale * zoom;
}

async function renderPageCanvas(pageNumber) {
  if (!pdfDoc) return;
  const entry = pageEls.get(pageNumber);
  if (!entry) return;
  const scale = getEffectiveScale();
  if (Math.abs((pageRenderedScale.get(pageNumber) || 0) - scale) < 0.01) return;

  const prevTask = pageRenderTasks.get(pageNumber);
  if (prevTask) {
    try { prevTask.cancel(); } catch {}
  }

  const page = await pdfDoc.getPage(pageNumber);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale });
  entry.canvas.width = Math.floor(viewport.width * dpr);
  entry.canvas.height = Math.floor(viewport.height * dpr);
  entry.canvas.style.width = viewport.width + 'px';
  entry.canvas.style.height = viewport.height + 'px';

  const task = page.render({
    canvas: entry.canvas,
    viewport,
    transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
  });
  pageRenderTasks.set(pageNumber, task);
  pageRenderedScale.set(pageNumber, scale);
  try {
    await task.promise;
  } catch {
    pageRenderedScale.delete(pageNumber);
  }
}

function resizeAllPages() {
  const scale = getEffectiveScale();
  pageLayouts.forEach((layout) => {
    const entry = pageEls.get(layout.pageNumber);
    if (!entry) return;
    entry.wrap.style.width = Math.round(layout.width * scale) + 'px';
    entry.wrap.style.height = Math.round(layout.height * scale) + 'px';
  });
  pageRenderedScale.clear();
  for (let p = 1; p <= Math.min(2, pageLayouts.length); p += 1) {
    void renderPageCanvas(p);
  }
  const active = sentences[currentIndex];
  if (active) void renderPageCanvas(active.pageNumber);
}

function buildViewer() {
  if (observer) observer.disconnect();
  pdfViewer.innerHTML = '';
  pageEls.clear();
  pageJump.innerHTML = '';
  pageRenderedScale.clear();

  fitScale = computeFitScale();
  const scale = getEffectiveScale();
  const frag = document.createDocumentFragment();

  pageLayouts.forEach((layout) => {
    const opt = document.createElement('option');
    opt.value = String(layout.pageNumber);
    opt.textContent = 'Page ' + layout.pageNumber;
    pageJump.appendChild(opt);

    const shell = document.createElement('div');
    shell.className = 'pdf-page-shell';
    shell.id = 'pdf-page-' + layout.pageNumber;

    const wrap = document.createElement('div');
    wrap.className = 'pdf-page-wrap';
    wrap.style.width = Math.round(layout.width * scale) + 'px';
    wrap.style.height = Math.round(layout.height * scale) + 'px';

    const canvas = document.createElement('canvas');
    const hoverLayer = document.createElement('div');
    hoverLayer.className = 'pdf-overlay';
    const hlLayer = document.createElement('div');
    hlLayer.className = 'pdf-overlay';

    wrap.appendChild(canvas);
    wrap.appendChild(hoverLayer);
    wrap.appendChild(hlLayer);

    const pSentences = pageSentencesMap.get(layout.pageNumber) || [];
    let lastHoverIdx = -1;

    wrap.addEventListener('mousemove', (e) => {
      const r = wrap.getBoundingClientRect();
      const hit = hitTestSentence(
        pSentences,
        (e.clientX - r.left) / Math.max(1, r.width),
        (e.clientY - r.top) / Math.max(1, r.height)
      );
      const nextIdx = hit ? hit.index : -1;
      if (nextIdx === lastHoverIdx) return;
      lastHoverIdx = nextIdx;
      hoverLayer.innerHTML = '';
      wrap.classList.toggle('hovering', Boolean(hit));
      if (hit && hit.index !== currentIndex) {
        hit.lineRects.forEach((lr) => {
          const div = document.createElement('div');
          div.className = 'pdf-hover-rect';
          div.style.left = (lr.x * 100) + '%';
          div.style.top = (lr.y * 100) + '%';
          div.style.width = (lr.w * 100) + '%';
          div.style.height = (lr.h * 100) + '%';
          hoverLayer.appendChild(div);
        });
      }
    });

    wrap.addEventListener('mouseleave', () => {
      lastHoverIdx = -1;
      hoverLayer.innerHTML = '';
      wrap.classList.remove('hovering');
    });

    wrap.addEventListener('click', (e) => {
      const r = wrap.getBoundingClientRect();
      const hit = hitTestSentence(
        pSentences,
        (e.clientX - r.left) / Math.max(1, r.width),
        (e.clientY - r.top) / Math.max(1, r.height)
      );
      if (hit) {
        hoverLayer.innerHTML = '';
        currentIndex = hit.index;
        speakCurrent();
      }
    });

    const caption = document.createElement('div');
    caption.className = 'pdf-page-caption';
    caption.textContent = 'Page ' + layout.pageNumber + ' of ' + pageLayouts.length;

    shell.appendChild(wrap);
    shell.appendChild(caption);
    frag.appendChild(shell);

    pageEls.set(layout.pageNumber, { shell, wrap, canvas, hoverLayer, hlLayer });
  });

  pdfViewer.appendChild(frag);

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const num = Number(entry.target.id.replace('pdf-page-', ''));
          if (num) void renderPageCanvas(num);
        }
      });
    },
    { rootMargin: '700px 0px' }
  );

  pageEls.forEach((entry) => observer.observe(entry.shell));
  for (let p = 1; p <= Math.min(2, pageLayouts.length); p += 1) {
    void renderPageCanvas(p);
  }
}

async function loadPdfData(buffer, fallbackName) {
  showBanner('');
  stopPlayback();
  emptyState.classList.add('hidden');
  pdfViewer.classList.add('hidden');
  loadingState.classList.remove('hidden');
  loadingDetail.textContent = 'Loading PDF pages…';

  if (pdfDoc) {
    await pdfDoc.destroy().catch(() => {});
    pdfDoc = null;
  }

  let doc;
  try {
    doc = await pdfjsLib.getDocument({ data: buffer }).promise;
  } catch (err) {
    loadingState.classList.add('hidden');
    emptyState.classList.remove('hidden');
    const msg =
      err && err.name === 'PasswordException'
        ? 'This PDF is password-protected and cannot be opened directly.'
        : 'Could not read this PDF file. Please try choosing another PDF.';
    showBanner(msg);
    return;
  }

  pdfDoc = doc;
  const meta = await doc.getMetadata().catch(() => ({}));
  const metaTitle = meta?.info && typeof meta.info.Title === 'string' ? meta.info.Title.trim() : '';
  const title = metaTitle || fallbackName.replace(/\\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'PDF Document';

  pageLayouts = [];
  pageSentencesMap = new Map();
  sentences = [];

  for (let p = 1; p <= doc.numPages; p += 1) {
    loadingDetail.textContent = 'Indexing page ' + p + ' of ' + doc.numPages + '…';
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    pageLayouts.push({ pageNumber: p, width: vp.width, height: vp.height });

    const content = await page.getTextContent();
    const pSentences = buildPageSentences(
      content.items || [],
      p,
      vp.width,
      vp.height,
      vp.transform,
      sentences.length
    );
    pageSentencesMap.set(p, pSentences);
    sentences.push(...pSentences);
  }

  docTitleBar.textContent = title;
  zoomOutBtn.classList.remove('hidden');
  zoomLabel.classList.remove('hidden');
  zoomInBtn.classList.remove('hidden');
  pageJump.classList.toggle('hidden', pageLayouts.length <= 1);
  loadingState.classList.add('hidden');
  pdfViewer.classList.remove('hidden');

  buildViewer();
  syncUI();

  if (!sentences.length) {
    showBanner('This PDF renders fine, but no selectable text was found inside it (it may be a scanned image PDF).');
  }
}

function isAllowedFileAccess() {
  return new Promise((resolve) => {
    if (chrome.extension && typeof chrome.extension.isAllowedFileSchemeAccess === 'function') {
      chrome.extension.isAllowedFileSchemeAccess((allowed) => resolve(Boolean(allowed)));
    } else {
      resolve(true);
    }
  });
}

function readLocalFileXhr(url) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      const ok = xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300);
      if (ok && xhr.response && xhr.response.byteLength > 0) {
        resolve(xhr.response);
      } else {
        reject(new Error('XHR status ' + xhr.status + ' (' + (xhr.response?.byteLength || 0) + ' bytes)'));
      }
    };
    xhr.onerror = () => reject(new Error('Browser refused local file read (status ' + xhr.status + ')'));
    xhr.send();
  });
}

async function loadPdfFromUrl(url) {
  showBanner('');
  emptyState.classList.add('hidden');
  loadingState.classList.remove('hidden');
  loadingDetail.textContent = 'Opening PDF from tab…';

  const cleanUrl = String(url || '').split('#')[0];
  const isFileUrl = /^file:/i.test(cleanUrl);
  const parts = cleanUrl.split('?')[0].split('/');
  const name = decodeURIComponent(parts[parts.length - 1] || 'document.pdf');

  try {
    let buffer;
    if (isFileUrl) {
      const allowed = await isAllowedFileAccess();
      if (!allowed) {
        throw new Error('FILE_ACCESS_DISABLED');
      }
      try {
        buffer = await readLocalFileXhr(cleanUrl);
      } catch (xhrErr) {
        try {
          const res = await fetch(cleanUrl);
          if (!res.ok && res.status !== 0) {
            throw new Error('fetch status ' + res.status);
          }
          const buf = await res.arrayBuffer();
          if (!buf || !buf.byteLength) {
            throw new Error('empty file buffer');
          }
          buffer = buf;
        } catch (fetchErr) {
          const xMsg = xhrErr instanceof Error ? xhrErr.message : String(xhrErr);
          const fMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
          throw new Error(xMsg + ' / ' + fMsg);
        }
      }
    } else {
      const res = await fetch(cleanUrl);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      buffer = await res.arrayBuffer();
    }
    await loadPdfData(buffer, name);
  } catch (err) {
    loadingState.classList.add('hidden');
    emptyState.classList.remove('hidden');
    const detail = err instanceof Error ? err.message : String(err || 'Unknown error');
    if (isFileUrl && detail === 'FILE_ACCESS_DISABLED') {
      showBanner(
        'Please turn ON "Allow access to file URLs" for Cadence in chrome://extensions, then reload the extension (or drop the PDF here).'
      );
    } else if (isFileUrl) {
      showBanner(
        'Could not automatically open this local PDF (' + detail + '). Drop it here or click "Choose PDF file" to read it right away.'
      );
    } else {
      showBanner(
        'This website blocked direct PDF access (' + detail + '). Drop the downloaded PDF here to view and read it aloud directly.'
      );
    }
    if (emptyDesc) {
      emptyDesc.textContent = 'Drop the PDF anywhere on this page or pick it from your computer to view and read aloud with mesm-tts.';
    }
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'CADENCE_MESM_EVENT') {
    if (msg.token !== runToken || state !== 'playing') return;
    if (msg.event === 'progress' && msg.duration > 0) {
      const idx = findWordIndexAtProgress(currentStops, msg.currentTime / msg.duration);
      if (idx !== currentWordIndex) {
        currentWordIndex = idx;
        applyHighlight(currentIndex, idx, false);
      }
    } else if (msg.event === 'ended') {
      advance(msg.token);
    } else if (msg.event === 'error' && sentences[currentIndex]) {
      speakBrowser(sentences[currentIndex], msg.token);
    }
  } else if (msg?.type === 'CADENCE_PDF_TOGGLE') {
    togglePlayPause();
  } else if (msg?.type === 'CADENCE_SETTINGS_UPDATED') {
    config = { ...config, ...msg.settings };
    populateVoices();
    syncUI();
    if (state !== 'idle') applyHighlight(currentIndex, currentWordIndex, false);
  }
});

playBtn.addEventListener('click', togglePlayPause);
prevBtn.addEventListener('click', () => {
  if (!sentences.length) return;
  currentIndex = Math.max(0, currentIndex - 1);
  speakCurrent();
});
nextBtn.addEventListener('click', () => {
  if (!sentences.length) return;
  currentIndex = Math.min(sentences.length - 1, currentIndex + 1);
  speakCurrent();
});
stopBtn.addEventListener('click', stopPlayback);
slowerBtn.addEventListener('click', () => {
  config.rate = Math.max(0.5, Number((config.rate - 0.1).toFixed(2)));
  chrome.storage.sync.set({ rate: config.rate });
  syncUI();
  if (state === 'playing') speakCurrent();
});
fasterBtn.addEventListener('click', () => {
  config.rate = Math.min(3, Number((config.rate + 0.1).toFixed(2)));
  chrome.storage.sync.set({ rate: config.rate });
  syncUI();
  if (state === 'playing') speakCurrent();
});
zoomOutBtn.addEventListener('click', () => {
  zoom = Math.max(0.6, Number((zoom - 0.15).toFixed(2)));
  syncUI();
  resizeAllPages();
});
zoomInBtn.addEventListener('click', () => {
  zoom = Math.min(2.0, Number((zoom + 0.15).toFixed(2)));
  syncUI();
  resizeAllPages();
});
engineSelect.addEventListener('change', (e) => {
  config.engineMode = e.target.value;
  chrome.storage.sync.set({ engineMode: config.engineMode });
  populateVoices();
  if (state === 'playing') speakCurrent();
});
voiceSelect.addEventListener('change', (e) => {
  if (config.engineMode === 'mesm') {
    config.mesmModel = e.target.value;
    chrome.storage.sync.set({ mesmModel: config.mesmModel });
  } else {
    config.voiceURI = e.target.value;
    chrome.storage.sync.set({ voiceURI: config.voiceURI });
  }
  if (state === 'playing') speakCurrent();
});
pageJump.addEventListener('change', (e) => {
  const target = document.getElementById('pdf-page-' + e.target.value);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

chooseBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const buf = await file.arrayBuffer();
  await loadPdfData(buf, file.name);
  fileInput.value = '';
});

dropZone.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types?.includes('Files')) {
    e.preventDefault();
    dropZone.classList.add('dragging');
  }
});
dropZone.addEventListener('dragleave', (e) => {
  if (e.target === dropZone) dropZone.classList.remove('dragging');
});
dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragging');
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const buf = await file.arrayBuffer();
  await loadPdfData(buf, file.name);
});

window.addEventListener('resize', () => {
  if (!pageLayouts.length) return;
  fitScale = computeFitScale();
  resizeAllPages();
});

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (!sentences.length) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayPause();
  } else if (e.code === 'ArrowRight') {
    e.preventDefault();
    currentIndex = Math.min(sentences.length - 1, currentIndex + 1);
    speakCurrent();
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault();
    currentIndex = Math.max(0, currentIndex - 1);
    speakCurrent();
  } else if (e.code === 'Escape') {
    stopPlayback();
  }
});

window.speechSynthesis.addEventListener('voiceschanged', populateVoices);

chrome.storage.sync.get(DEFAULT_CONFIG, (saved) => {
  config = { ...DEFAULT_CONFIG, ...saved };
  populateVoices();
  syncUI();
  const params = new URLSearchParams(window.location.search);
  const src = params.get('src');
  if (src) {
    void loadPdfFromUrl(src);
  }
});
`;

  return { pdfReaderHtml, pdfReaderCss, pdfReaderJs };
}
