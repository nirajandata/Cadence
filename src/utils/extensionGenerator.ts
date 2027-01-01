import JSZip from 'jszip';
import type { ExtensionFile, ReaderSettings } from '../types';

export function buildExtensionFiles(settings: ReaderSettings): ExtensionFile[] {
  const defaultConfig = {
    rate: Number(settings.rate.toFixed(2)),
    pitch: Number(settings.pitch.toFixed(2)),
    volume: Number(settings.volume.toFixed(2)),
    voiceURI: settings.voiceURI || '',
    highlightMode: settings.highlightMode,
    highlightColor: settings.highlightColor,
    autoScroll: settings.autoScroll,
    pauseBetweenSentencesMs: settings.pauseBetweenSentencesMs,
  };

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'Cadence - Free Read Aloud',
      version: '1.0.0',
      description:
        'Microsoft Read Aloud-style webpage reader with adjustable speeds, natural browser voices, and live highlighting. Completely free.',
      permissions: ['activeTab', 'scripting', 'storage', 'contextMenus'],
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

  const backgroundJs = `// Cadence Read Aloud — Manifest V3 service worker
const MENU_READ_SELECTION = 'cadence-read-selection';
const MENU_READ_PAGE = 'cadence-read-page';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_READ_SELECTION,
    title: 'Read selected text aloud',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: MENU_READ_PAGE,
    title: 'Read this page aloud',
    contexts: ['page'],
  });
});

async function sendToTab(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // Inject content script lazily if the tab was open before install
    await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tabId, message);
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === MENU_READ_SELECTION) {
    sendToTab(tab.id, { type: 'CADENCE_READ_SELECTION' });
  } else if (info.menuItemId === MENU_READ_PAGE) {
    sendToTab(tab.id, { type: 'CADENCE_READ_PAGE' });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-read-aloud') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    sendToTab(tab.id, { type: 'CADENCE_TOGGLE' });
  }
});
`;

  const contentCss = `/* Cadence floating Read Aloud toolbar and inline highlight styles */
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
  opacity: 0.72;
  padding: 0 4px;
  white-space: nowrap;
}

.cadence-active-block {
  border-radius: 4px;
  transition: background-color 150ms ease;
}

.cadence-highlight-amber {
  background-color: rgba(250, 204, 21, 0.38) !important;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.38);
}

.cadence-highlight-blue {
  background-color: rgba(59, 130, 246, 0.25) !important;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.25);
}

.cadence-highlight-mint {
  background-color: rgba(16, 185, 129, 0.25) !important;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.25);
}

.cadence-highlight-lavender {
  background-color: rgba(139, 92, 246, 0.25) !important;
  box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.25);
}
`;

  const contentJs = `(() => {
  if (window.__cadenceLoaded) return;
  window.__cadenceLoaded = true;

  const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};

  const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;
  const ENHANCED_RE = /enhanced|premium|google|samantha|daniel|moira|tessa|karen/i;

  let config = { ...DEFAULT_CONFIG };
  let items = [];
  let currentIndex = 0;
  let state = 'idle';
  let activeEl = null;
  let barEl = null;

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(DEFAULT_CONFIG, (saved) => {
        config = { ...DEFAULT_CONFIG, ...saved };
        resolve(config);
      });
    });
  }

  function rankVoices() {
    const raw = window.speechSynthesis.getVoices() || [];
    return raw.slice().sort((a, b) => {
      const score = (v) => {
        const s = v.name + ' ' + v.voiceURI;
        if (NATURAL_RE.test(s)) return 100;
        if (ENHANCED_RE.test(s)) return 60;
        return 10;
      };
      return score(b) - score(a);
    });
  }

  function clearHighlight() {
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

  function applyHighlight(el) {
    clearHighlight();
    if (!el) return;
    el.classList.add('cadence-active-block', 'cadence-highlight-' + (config.highlightColor || 'amber'));
    activeEl = el;
    if (config.autoScroll) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function extractPageBlocks() {
    const root = document.querySelector('article, main, [role="main"]') || document.body;
    const nodes = Array.from(root.querySelectorAll('h1, h2, h3, p, li, blockquote'));
    return nodes
      .filter((el) => {
        if (el.closest('#cadence-bar, nav, header, footer, aside, script, style')) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        const text = (el.innerText || '').replace(/\\s+/g, ' ').trim();
        return text.length >= 20;
      })
      .map((el) => ({
        text: (el.innerText || '').replace(/\\s+/g, ' ').trim(),
        el,
      }));
  }

  function ensureBar() {
    if (barEl && document.body.contains(barEl)) return barEl;
    barEl = document.createElement('div');
    barEl.id = 'cadence-bar';
    barEl.innerHTML = \`
      <button data-action="prev" title="Previous">◀</button>
      <button data-action="toggle" class="cadence-primary" title="Play / Pause">Pause</button>
      <button data-action="next" title="Next">▶</button>
      <button data-action="slower" title="Slower">−</button>
      <span class="cadence-meta" data-role="rate">\${config.rate.toFixed(2)}×</span>
      <button data-action="faster" title="Faster">+</button>
      <select data-role="voice" aria-label="Select voice"></select>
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
      if (action === 'close') stopAndClose();
      if (action === 'slower') updateRate(Math.max(0.5, Number((config.rate - 0.1).toFixed(2))));
      if (action === 'faster') updateRate(Math.min(3, Number((config.rate + 0.1).toFixed(2))));
    });

    barEl.querySelector('[data-role="voice"]').addEventListener('change', (e) => {
      config.voiceURI = e.target.value;
      chrome.storage.sync.set({ voiceURI: config.voiceURI });
      if (state === 'playing') speakCurrent();
    });

    document.body.appendChild(barEl);
    populateVoiceSelect();
    return barEl;
  }

  function populateVoiceSelect() {
    if (!barEl) return;
    const select = barEl.querySelector('[data-role="voice"]');
    const voices = rankVoices();
    select.innerHTML = '';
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
  }

  function updateRate(nextRate) {
    config.rate = nextRate;
    chrome.storage.sync.set({ rate: nextRate });
    syncBar();
    if (state === 'playing') speakCurrent();
  }

  function speakCurrent() {
    if (!items.length || currentIndex >= items.length) {
      stopAndClose();
      return;
    }
    window.speechSynthesis.cancel();
    const item = items[currentIndex];
    const utterance = new SpeechSynthesisUtterance(item.text);
    const voices = rankVoices();
    const picked = voices.find((v) => v.voiceURI === config.voiceURI) || voices[0];
    if (picked) {
      utterance.voice = picked;
      utterance.lang = picked.lang;
    }
    utterance.rate = config.rate;
    utterance.pitch = config.pitch;
    utterance.volume = config.volume;

    applyHighlight(item.el);
    state = 'playing';
    syncBar();

    utterance.onend = () => {
      if (state !== 'playing') return;
      if (currentIndex + 1 < items.length) {
        currentIndex += 1;
        setTimeout(() => {
          if (state === 'playing') speakCurrent();
        }, config.pauseBetweenSentencesMs || 120);
      } else {
        stopAndClose();
      }
    };

    setTimeout(() => window.speechSynthesis.speak(utterance), 25);
  }

  function jumpTo(index) {
    if (!items.length) return;
    currentIndex = Math.max(0, Math.min(index, items.length - 1));
    speakCurrent();
  }

  function togglePlayPause() {
    if (state === 'playing') {
      window.speechSynthesis.pause();
      state = 'paused';
      syncBar();
    } else if (state === 'paused') {
      window.speechSynthesis.resume();
      state = 'playing';
      syncBar();
    } else {
      startPage();
    }
  }

  function stopAndClose() {
    window.speechSynthesis.cancel();
    state = 'idle';
    clearHighlight();
    if (barEl) {
      barEl.remove();
      barEl = null;
    }
  }

  async function startPage() {
    await loadSettings();
    items = extractPageBlocks();
    if (!items.length) return;
    currentIndex = 0;
    ensureBar();
    speakCurrent();
  }

  async function startSelection() {
    await loadSettings();
    const selected = window.getSelection()?.toString().trim();
    if (!selected) return startPage();
    items = selected.split(/\\n+/).filter(Boolean).map((text) => ({ text, el: null }));
    currentIndex = 0;
    ensureBar();
    speakCurrent();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'CADENCE_READ_PAGE') startPage();
    if (msg?.type === 'CADENCE_READ_SELECTION') startSelection();
    if (msg?.type === 'CADENCE_TOGGLE') togglePlayPause();
    if (msg?.type === 'CADENCE_STOP') stopAndClose();
    if (msg?.type === 'CADENCE_SETTINGS_UPDATED') {
      config = { ...config, ...msg.settings };
      syncBar();
      populateVoiceSelect();
      if (state === 'playing') speakCurrent();
    }
  });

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
      <h1>Cadence</h1>
      <span class="sub">Free Read Aloud</span>
    </header>

    <div class="actions">
      <button id="read-page" class="primary">Read full page</button>
      <button id="read-selection">Read selection</button>
    </div>

    <div class="field">
      <label for="voice">Voice (natural ranked first)</label>
      <select id="voice"></select>
    </div>

    <div class="field">
      <div class="row">
        <label for="rate">Reading speed</label>
        <span id="rate-val" class="mono">1.0×</span>
      </div>
      <input id="rate" type="range" min="0.5" max="3" step="0.05" />
    </div>

    <div class="field">
      <div class="row">
        <label for="pitch">Pitch</label>
        <span id="pitch-val" class="mono">1.0</span>
      </div>
      <input id="pitch" type="range" min="0.7" max="1.3" step="0.05" />
    </div>

    <div class="field">
      <label for="highlight">Highlight color</label>
      <select id="highlight">
        <option value="amber">Warm Amber</option>
        <option value="blue">Cobalt Sky</option>
        <option value="mint">Sage Mint</option>
        <option value="lavender">Soft Violet</option>
      </select>
    </div>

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
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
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
  margin-bottom: 16px;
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
input[type="range"] {
  accent-color: #3b82f6;
}
input[type="checkbox"] {
  accent-color: #3b82f6;
}
.mono {
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 600;
  color: #60a5fa;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 14px;
  font-size: 12px;
  color: #cbd5e1;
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
.link-btn:hover {
  background: transparent;
  text-decoration: underline;
}
`;

  const popupJs = `const DEFAULT_CONFIG = ${JSON.stringify(defaultConfig, null, 2)};
const NATURAL_RE = /natural|neural|multilingual|online|aria|jenny|guy|ava|andrew|emma|brian|sonia|ryan|libby|clara/i;

const voiceEl = document.getElementById('voice');
const rateEl = document.getElementById('rate');
const rateVal = document.getElementById('rate-val');
const pitchEl = document.getElementById('pitch');
const pitchVal = document.getElementById('pitch-val');
const highlightEl = document.getElementById('highlight');
const autoScrollEl = document.getElementById('autoscroll');

let current = { ...DEFAULT_CONFIG };

function formatRate(val) {
  return Number(val).toFixed(2).replace(/\\.00$/, '') + '×';
}

function populateVoices() {
  const raw = window.speechSynthesis.getVoices() || [];
  const sorted = raw.slice().sort((a, b) => {
    const sa = NATURAL_RE.test(a.name) ? 10 : 0;
    const sb = NATURAL_RE.test(b.name) ? 10 : 0;
    return sb - sa || a.name.localeCompare(b.name);
  });
  voiceEl.innerHTML = '';
  sorted.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = v.name + (NATURAL_RE.test(v.name) ? ' (Natural)' : '');
    if (v.voiceURI === current.voiceURI) opt.selected = true;
    voiceEl.appendChild(opt);
  });
}

async function notifyActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, payload);
  } catch {
    await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tab.id, payload);
  }
}

function save(partial) {
  current = { ...current, ...partial };
  chrome.storage.sync.set(partial);
  notifyActiveTab({ type: 'CADENCE_SETTINGS_UPDATED', settings: partial });
}

chrome.storage.sync.get(DEFAULT_CONFIG, (saved) => {
  current = { ...DEFAULT_CONFIG, ...saved };
  rateEl.value = current.rate;
  rateVal.textContent = formatRate(current.rate);
  pitchEl.value = current.pitch;
  pitchVal.textContent = Number(current.pitch).toFixed(2).replace(/\\.00$/, '');
  highlightEl.value = current.highlightColor;
  autoScrollEl.checked = Boolean(current.autoScroll);
  populateVoices();
});

window.speechSynthesis.addEventListener('voiceschanged', populateVoices);

voiceEl.addEventListener('change', () => save({ voiceURI: voiceEl.value }));
rateEl.addEventListener('input', () => {
  rateVal.textContent = formatRate(rateEl.value);
  save({ rate: Number(rateEl.value) });
});
pitchEl.addEventListener('input', () => {
  pitchVal.textContent = Number(pitchEl.value).toFixed(2).replace(/\\.00$/, '');
  save({ pitch: Number(pitchEl.value) });
});
highlightEl.addEventListener('change', () => save({ highlightColor: highlightEl.value }));
autoScrollEl.addEventListener('change', () => save({ autoScroll: autoScrollEl.checked }));

document.getElementById('read-page').addEventListener('click', () => {
  notifyActiveTab({ type: 'CADENCE_READ_PAGE' });
  window.close();
});

document.getElementById('read-selection').addEventListener('click', () => {
  notifyActiveTab({ type: 'CADENCE_READ_SELECTION' });
  window.close();
});

document.getElementById('test-voice').addEventListener('click', () => {
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance('Hello! This is your selected Cadence reading voice.');
  const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === current.voiceURI);
  if (match) u.voice = match;
  u.rate = current.rate;
  u.pitch = current.pitch;
  window.speechSynthesis.speak(u);
});
`;

  const readmeMd = `# Cadence — Free Read Aloud Chrome Extension

A lightweight, completely free Manifest V3 Chrome extension inspired by Microsoft Read Aloud. Uses your browser's built-in natural and neural voices—no API keys, no accounts, and no subscriptions.

## Quick Install (Chrome, Edge, Brave, Arc)

1. Unzip this folder somewhere permanent (for example, \`Documents/cadence-extension\`).
2. Open \`chrome://extensions\` in your browser address bar.
3. Toggle **Developer mode** ON (top-right corner).
4. Click **Load unpacked** and select the unzipped folder.
5. Pin **Cadence** to your toolbar and press **Alt+Shift+R** on any article to listen.

## Features Included

- Natural & neural browser voice ranking
- Live speed control from 0.5× to 3.0×
- Pitch tuning and highlight color selection
- Floating webpage toolbar with previous / next / pause / speed controls
- Right-click context menu ("Read selected text aloud")
- Keyboard shortcut (\`Alt+Shift+R\`)
- Synced preferences via \`chrome.storage.sync\`
`;

  return [
    {
      path: 'manifest.json',
      language: 'json',
      description: 'Manifest V3 permissions, icons, context menu, and keyboard shortcut.',
      content: manifestJson,
    },
    {
      path: 'background.js',
      language: 'javascript',
      description: 'Service worker wiring the right-click menu and Alt+Shift+R shortcut.',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      description: 'Extracts page prose, injects the floating toolbar, and drives speech playback.',
      content: contentJs,
    },
    {
      path: 'content.css',
      language: 'css',
      description: 'Styles the floating Read Aloud bar and subtle block highlight colors.',
      content: contentCss,
    },
    {
      path: 'popup.html',
      language: 'html',
      description: 'Compact toolbar popup markup for starting playback and tweaking defaults.',
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      description: 'Clean styling for the extension toolbar popup.',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      description: 'Handles voice ranking, speed/pitch controls, and storage sync in the popup.',
      content: popupJs,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Four-step install instructions for loading the unpacked extension.',
      content: readmeMd,
    },
  ];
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

    const r = Math.round(size * 0.24);
    ctx.fillStyle = '#2563EB';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();

    // Minimalist three-bar sound cadence glyph
    ctx.fillStyle = '#FFFFFF';
    const barW = Math.max(2, Math.round(size * 0.12));
    const gap = Math.max(2, Math.round(size * 0.1));
    const totalW = barW * 3 + gap * 2;
    const startX = Math.round((size - totalW) / 2);

    const heights = [0.34, 0.58, 0.42];
    heights.forEach((hRatio, idx) => {
      const h = Math.max(4, Math.round(size * hRatio));
      const x = startX + idx * (barW + gap);
      const y = Math.round((size - h) / 2);
      const br = barW / 2;
      ctx.beginPath();
      ctx.moveTo(x + br, y);
      ctx.lineTo(x + barW - br, y);
      ctx.quadraticCurveTo(x + barW, y, x + barW, y + br);
      ctx.lineTo(x + barW, y + h - br);
      ctx.quadraticCurveTo(x + barW, y + h, x + barW - br, y + h);
      ctx.lineTo(x + br, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - br);
      ctx.lineTo(x, y + br);
      ctx.quadraticCurveTo(x, y, x + br, y);
      ctx.closePath();
      ctx.fill();
    });

    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG icon'));
    }, 'image/png');
  });
}

export async function downloadExtensionZip(settings: ReaderSettings): Promise<void> {
  const zip = new JSZip();

  // Place manifest.json and all extension files directly at the ZIP root so
  // extracting into any folder (e.g. Downloads/New Folder) works immediately
  // with Chrome's "Load unpacked" picker.
  const files = buildExtensionFiles(settings);
  files.forEach((file) => {
    zip.file(file.path, file.content);
  });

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
