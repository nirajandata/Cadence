export function buildPdfReaderAssets(defaultConfig: Record<string, unknown>) {
  const pdfReaderHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Cadence — PDF Reader</title>
    <link rel="stylesheet" href="pdf-reader.css" />
  </head>
  <body>
    <header class="topbar">
      <div class="brand">
        <span class="logo" aria-hidden="true"></span>
        <span class="brand-name">Cadence</span>
        <span class="brand-sub">PDF Reader</span>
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
            Runs 100% offline with bundled <strong>mesm-tts</strong> (Heart v5.9) or Browser voices, with click-to-read jumping and live sentence &amp; word highlighting.
          </p>
          <button id="choose-btn" type="button" class="primary lg">Choose PDF file</button>
          <p class="hint">Or drag and drop a .pdf file anywhere on this page.</p>
        </div>
      </section>

      <section id="loading-state" class="empty hidden">
        <div class="empty-card">
          <h2 id="loading-title">Extracting PDF text…</h2>
          <p id="loading-detail" class="muted">Preparing paragraphs for natural playback.</p>
        </div>
      </section>

      <article id="reader" class="reader hidden">
        <div class="doc-header">
          <div id="doc-meta" class="doc-meta"></div>
          <h1 id="doc-title" class="doc-title"></h1>
          <p class="doc-hint">Click any sentence to start reading from that point. Space pauses or resumes.</p>
        </div>
        <div id="pages-root" class="pages"></div>
      </article>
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
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  background: rgba(11, 17, 32, 0.94);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid #1e293b;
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
  background: #2563eb;
  display: inline-block;
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.14);
}
.brand-name {
  font-weight: 700;
  font-size: 15px;
  color: #f8fafc;
}
.brand-sub {
  font-size: 12px;
  color: #64748b;
  padding-left: 6px;
  border-left: 1px solid #334155;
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
  margin: 0 4px;
}
button,
.file-btn {
  all: unset;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  background: #1e293b;
  border: 1px solid #334155;
  transition: background 140ms ease, border-color 140ms ease;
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
  padding: 0 14px;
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
  height: 32px;
  max-width: 170px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid #334155;
  background: #0f172a;
  color: #f1f5f9;
  font-size: 12px;
}

.container {
  max-width: 820px;
  margin: 0 auto;
  padding: 28px 20px 64px;
  min-height: calc(100vh - 60px);
}
.container.dragging {
  outline: 2px dashed #3b82f6;
  outline-offset: -12px;
  background: rgba(37, 99, 235, 0.06);
}

.banner {
  margin-bottom: 18px;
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

.reader {
  background: #0f172a;
  border: 1px solid #1e293b;
  border-radius: 14px;
  padding: 36px 40px;
}
@media (max-width: 640px) {
  .reader {
    padding: 24px 20px;
  }
}
.doc-header {
  padding-bottom: 20px;
  margin-bottom: 24px;
  border-bottom: 1px solid #1e293b;
}
.doc-meta {
  font-size: 12px;
  color: #94a3b8;
}
.doc-title {
  margin: 8px 0 6px;
  font-size: 28px;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: #f8fafc;
  font-family: Georgia, "Times New Roman", serif;
}
.doc-hint {
  margin: 0;
  font-size: 12px;
  color: #64748b;
}

.pages {
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.page-block {
  scroll-margin-top: 84px;
}
.page-label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #64748b;
  margin-bottom: 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(51, 65, 85, 0.55);
}
.pdf-para {
  margin: 0 0 18px;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 18px;
  line-height: 1.8;
  color: #e2e8f0;
}
.sent {
  cursor: pointer;
  border-radius: 4px;
  padding: 1px 2px;
  margin-right: 3px;
  transition: background-color 120ms ease;
}
.sent:hover {
  background: rgba(148, 163, 184, 0.14);
}
.word {
  border-radius: 3px;
  padding: 0 1px;
}

/* Highlight themes */
.sent.active-amber {
  background: rgba(250, 204, 21, 0.24);
}
.word.active-amber {
  background: rgba(250, 204, 21, 0.65);
  color: #0f172a;
}
.sent.active-blue {
  background: rgba(59, 130, 246, 0.26);
}
.word.active-blue {
  background: rgba(59, 130, 246, 0.72);
  color: #ffffff;
}
.sent.active-mint {
  background: rgba(16, 185, 129, 0.24);
}
.word.active-mint {
  background: rgba(16, 185, 129, 0.68);
  color: #052e16;
}
.sent.active-lavender {
  background: rgba(139, 92, 246, 0.26);
}
.word.active-lavender {
  background: rgba(139, 92, 246, 0.72);
  color: #ffffff;
}

.sent.underline-amber {
  text-decoration: underline 2.5px #facc15;
  text-underline-offset: 4px;
}
.sent.underline-blue {
  text-decoration: underline 2.5px #60a5fa;
  text-underline-offset: 4px;
}
.sent.underline-mint {
  text-decoration: underline 2.5px #34d399;
  text-underline-offset: 4px;
}
.sent.underline-lavender {
  text-decoration: underline 2.5px #a78bfa;
  text-underline-offset: 4px;
}
`;

  const pdfReaderJs = `// Cadence offline PDF Reader powered by bundled pdfjs-dist + mesm-tts offscreen engine
import * as pdfjsLib from './pdfjs/pdf.min.mjs';

pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('pdfjs/pdf.worker.min.mjs');

const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};

const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;
const ENHANCED_RE = /enhanced|premium|google uk english female|google uk english|google us english|google|samantha|daniel|moira|tessa|karen/i;
const ROBOTIC_RE = /microsoft david|microsoft zira|microsoft mark|microsoft richard|microsoft linda|espeak|festival|compact|zarvox|fred|albert|ralph|bruce/i;

const prevBtn = document.getElementById('prev-btn');
const playBtn = document.getElementById('play-btn');
const nextBtn = document.getElementById('next-btn');
const stopBtn = document.getElementById('stop-btn');
const slowerBtn = document.getElementById('slower-btn');
const fasterBtn = document.getElementById('faster-btn');
const rateLabel = document.getElementById('rate-label');
const engineSelect = document.getElementById('engine-select');
const voiceSelect = document.getElementById('voice-select');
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
const readerEl = document.getElementById('reader');
const docMeta = document.getElementById('doc-meta');
const docTitle = document.getElementById('doc-title');
const pagesRoot = document.getElementById('pages-root');

let config = { ...DEFAULT_CONFIG };
let sentences = [];
let sentenceEls = [];
let currentIndex = 0;
let currentWordIndex = -1;
let currentStops = [];
let state = 'idle';
let runToken = 0;
let browserWordTimer = null;
let browserWordStartTimer = null;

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
  progressLabel.textContent = sentences.length ? (currentIndex + 1) + '/' + sentences.length : '0/0';
  playBtn.textContent = state === 'playing' ? 'Pause' : state === 'paused' ? 'Resume' : 'Read aloud';
  playBtn.disabled = sentences.length === 0;
  prevBtn.disabled = sentences.length === 0 || currentIndex <= 0;
  nextBtn.disabled = sentences.length === 0 || currentIndex >= sentences.length - 1;
  stopBtn.disabled = state === 'idle' && currentIndex === 0;
}

function sendMesmCmd(cmd, extra = {}) {
  chrome.runtime.sendMessage({
    type: 'CADENCE_MESM_CMD',
    cmd,
    ...extra,
  }).catch(() => {});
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
    let wt = Math.max(1.5, w.length * 0.85 + 1.2);
    if (/[,;:]$/.test(w)) wt += 2.2;
    if (/[.!?]["'”’)]*$/.test(w)) wt += 3.0;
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

function splitSentences(text) {
  const cleaned = text.replace(/\\s+/g, ' ').trim();
  if (!cleaned) return [];
  const re = /[^.!?]+[.!?]+["'”’)]*|[^.!?]+$/g;
  const out = [];
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const t = m[0].trim();
    if (t) out.push(t);
  }
  return out;
}

function appendWrappedText(target, next) {
  const cleanNext = next.trim();
  if (!cleanNext) return target;
  if (!target) return cleanNext;
  if (/[A-Za-z]-$/.test(target) && /^[a-z]/.test(cleanNext)) {
    return target.slice(0, -1) + cleanNext;
  }
  return target + ' ' + cleanNext;
}

function reconstructParagraphs(items) {
  const lines = [];
  let currentLine = '';
  let currentY = null;
  let currentHeight = 12;

  const flushLine = () => {
    const trimmed = currentLine.replace(/\\s+/g, ' ').trim();
    if (trimmed) lines.push({ text: trimmed, y: currentY ?? 0, height: currentHeight });
    currentLine = '';
  };

  for (const item of items) {
    const raw = typeof item.str === 'string' ? item.str : '';
    const y = Array.isArray(item.transform) ? Number(item.transform[5]) : currentY ?? 0;
    const h =
      typeof item.height === 'number' && item.height > 0
        ? item.height
        : Array.isArray(item.transform)
          ? Math.abs(Number(item.transform[3])) || Math.abs(Number(item.transform[0])) || 12
          : 12;

    if (currentY !== null && Math.abs(y - currentY) > Math.max(4, Math.min(h, currentHeight) * 0.45)) {
      flushLine();
      currentY = y;
      currentHeight = h;
    } else if (currentY === null) {
      currentY = y;
      currentHeight = h;
    }

    if (raw) {
      if (currentLine && !/\\s$/.test(currentLine) && !/^\\s/.test(raw) && !/^[,.;:!?\\)\\]]/.test(raw)) {
        currentLine += raw.length <= 2 ? raw : ' ' + raw;
      } else {
        currentLine += raw;
      }
    }
    if (item.hasEOL) {
      flushLine();
      currentY = null;
    }
  }
  flushLine();
  if (!lines.length) return [];

  const gaps = [];
  for (let i = 1; i < lines.length; i += 1) {
    const diff = Math.abs(lines[i - 1].y - lines[i].y);
    if (diff > 2 && diff < 60) gaps.push(diff);
  }
  gaps.sort((a, b) => a - b);
  const typicalGap = gaps.length ? gaps[Math.floor((gaps.length - 1) * 0.25)] : 15;
  const threshold = Math.max(typicalGap * 1.4, 18);

  const paragraphs = [];
  let buf = lines[0].text;
  for (let i = 1; i < lines.length; i += 1) {
    const prev = lines[i - 1];
    const curr = lines[i];
    const gap = Math.abs(prev.y - curr.y);
    const heightShift = Math.abs(prev.height - curr.height) > Math.max(2.5, typicalGap * 0.2);
    const startsBullet = /^[•\\-–—*]\\s+/.test(curr.text) || /^\\d{1,2}[.)]\\s+/.test(curr.text);
    const looksLikeHeading =
      prev.text.length < 75 &&
      !/[.!?,;:]$/.test(prev.text) &&
      (heightShift || gap > typicalGap * 1.2);

    if (gap > threshold || startsBullet || heightShift || looksLikeHeading) {
      if (buf.trim()) paragraphs.push(buf.trim());
      buf = curr.text;
    } else {
      buf = appendWrappedText(buf, curr.text);
    }
  }
  if (buf.trim()) paragraphs.push(buf.trim());
  return paragraphs.filter(Boolean);
}

let activeSentEl = null;
let activeWordEl = null;

function clearHighlight() {
  if (activeSentEl) {
    activeSentEl.className = 'sent';
    activeSentEl = null;
  }
  if (activeWordEl) {
    activeWordEl.className = 'word';
    activeWordEl = null;
  }
}

function applyHighlight(idx, wordIdx, shouldScroll) {
  clearHighlight();
  const el = sentenceEls[idx];
  if (!el) return;
  const mode = config.highlightMode || 'sentence-and-word';
  const color = config.highlightColor || 'amber';

  if (mode === 'sentence-and-word' || mode === 'sentence') {
    el.classList.add('active-' + color);
  } else if (mode === 'underline') {
    el.classList.add('underline-' + color);
  }
  activeSentEl = el;

  if ((mode === 'sentence-and-word' || mode === 'word') && wordIdx >= 0) {
    const wEl = el.querySelector('[data-w="' + wordIdx + '"]');
    if (wEl) {
      wEl.classList.add('active-' + color);
      activeWordEl = wEl;
    }
  }

  if (shouldScroll && config.autoScroll !== false) {
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < 90 || rect.bottom > vh - 70) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

function renderDocument(title, pageCount, pages) {
  stopPlayback();
  sentences = [];
  sentenceEls = [];
  pagesRoot.innerHTML = '';
  pageJump.innerHTML = '';

  let wordTotal = 0;
  const frag = document.createDocumentFragment();

  pages.forEach((pg) => {
    const pageEl = document.createElement('section');
    pageEl.className = 'page-block';
    pageEl.id = 'pdf-page-' + pg.pageNumber;

    const label = document.createElement('div');
    label.className = 'page-label';
    label.textContent = 'Page ' + pg.pageNumber + ' of ' + pageCount;
    pageEl.appendChild(label);

    const opt = document.createElement('option');
    opt.value = String(pg.pageNumber);
    opt.textContent = 'Page ' + pg.pageNumber;
    pageJump.appendChild(opt);

    pg.paragraphs.forEach((paraText) => {
      const pEl = document.createElement('p');
      pEl.className = 'pdf-para';

      splitSentences(paraText).forEach((sText) => {
        const idx = sentences.length;
        const words = sText.split(/\\s+/).filter(Boolean);
        wordTotal += words.length;
        const wordStarts = [];
        let cursor = 0;
        words.forEach((w) => {
          const pos = sText.indexOf(w, cursor);
          wordStarts.push(pos >= 0 ? pos : cursor);
          cursor = (pos >= 0 ? pos : cursor) + w.length;
        });

        sentences.push({ text: sText, words, wordStarts, pageNumber: pg.pageNumber });

        const sEl = document.createElement('span');
        sEl.className = 'sent';
        words.forEach((w, wIdx) => {
          const wEl = document.createElement('span');
          wEl.className = 'word';
          wEl.dataset.w = String(wIdx);
          wEl.textContent = w + (wIdx < words.length - 1 ? ' ' : '');
          sEl.appendChild(wEl);
        });
        sEl.addEventListener('click', () => {
          currentIndex = idx;
          speakCurrent();
        });
        sentenceEls.push(sEl);
        pEl.appendChild(sEl);
      });

      pageEl.appendChild(pEl);
    });

    frag.appendChild(pageEl);
  });

  pagesRoot.appendChild(frag);
  docTitle.textContent = title;
  docMeta.textContent =
    (pageCount === 1 ? '1 page' : pageCount + ' pages') + ' · ' + wordTotal.toLocaleString() + ' words';
  pageJump.classList.toggle('hidden', pages.length <= 1);
  emptyState.classList.add('hidden');
  loadingState.classList.add('hidden');
  readerEl.classList.remove('hidden');
  syncUI();
}

async function loadPdfData(buffer, fallbackName) {
  showBanner('');
  emptyState.classList.add('hidden');
  readerEl.classList.add('hidden');
  loadingState.classList.remove('hidden');
  loadingDetail.textContent = 'Opening PDF…';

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

  try {
    const meta = await doc.getMetadata().catch(() => ({}));
    const metaTitle = meta?.info && typeof meta.info.Title === 'string' ? meta.info.Title.trim() : '';
    const title = metaTitle || fallbackName.replace(/\\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'PDF Document';

    const pages = [];
    for (let p = 1; p <= doc.numPages; p += 1) {
      loadingDetail.textContent = 'Reading page ' + p + ' of ' + doc.numPages + '…';
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const paragraphs = reconstructParagraphs(content.items || []);
      if (paragraphs.length) pages.push({ pageNumber: p, paragraphs });
    }

    if (!pages.length) {
      loadingState.classList.add('hidden');
      emptyState.classList.remove('hidden');
      showBanner('No selectable text found in this PDF. It may be a scanned image PDF without embedded text.');
      return;
    }

    renderDocument(title, doc.numPages, pages);
  } finally {
    await doc.destroy().catch(() => {});
  }
}

async function loadPdfFromUrl(url) {
  showBanner('');
  emptyState.classList.add('hidden');
  loadingState.classList.remove('hidden');
  loadingDetail.textContent = 'Downloading PDF from tab…';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buffer = await res.arrayBuffer();
    const parts = url.split('?')[0].split('/');
    const name = decodeURIComponent(parts[parts.length - 1] || 'document.pdf');
    await loadPdfData(buffer, name);
  } catch {
    loadingState.classList.add('hidden');
    emptyState.classList.remove('hidden');
    const isFileUrl = /^file:/i.test(url);
    showBanner(
      isFileUrl
        ? 'Chrome blocked automatic access to this local file. Drop the PDF here or click "Choose PDF file" (or enable "Allow access to file URLs" in chrome://extensions).'
        : 'This website blocked direct PDF access. Download the PDF or drag and drop it here to read aloud offline.'
    );
    if (emptyDesc) {
      emptyDesc.textContent = 'Drop the PDF anywhere on this page or pick it from your computer to read aloud with mesm-tts.';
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
