// Context-aware English heteronym disambiguator for mesm-tts (Misaki US phoneme alphabet).
// Key Misaki vowels: ɪ = short i (in/lives verb), I = diphthong /aɪ/ (tiny/lives noun),
// i = /iː/ (reed/read pres.), ɛ = /ɛ/ (red/read past), O = /oʊ/, W = /aʊ/, A = /eɪ/.

const lowerWord = (s) => (s || '').toLowerCase().replace(/^[^a-z]+|[^a-z']+$/g, '');

function getCtxWords(toks, idx) {
  const words = [];
  let myPos = -1;
  for (let i = 0; i < toks.length; i += 1) {
    if (toks[i].punct) continue;
    const raw = (toks[i].subs || []).join('').replaceAll('’', "'");
    const lw = lowerWord(raw);
    if (!lw) continue;
    if (i === idx) myPos = words.length;
    words.push({ raw, lw, tokIdx: i });
  }
  return { words, myPos };
}

function clauseHas(words, set) {
  return words.some((w) => set.has(w.lw));
}

function isPrevIn(words, pos, set, distance = 1) {
  for (let d = 1; d <= distance; d += 1) {
    const w = words[pos - d];
    if (w && set.has(w.lw)) return true;
  }
  return false;
}

function isNextIn(words, pos, set, distance = 1) {
  for (let d = 1; d <= distance; d += 1) {
    const w = words[pos + d];
    if (w && set.has(w.lw)) return true;
  }
  return false;
}

// Punctuation-aware immediate neighbor (doesn't jump across commas/periods)
function immediatePrev(toks, idx) {
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (toks[i].punct) return null;
    const lw = lowerWord((toks[i].subs || []).join('').replaceAll('’', "'"));
    if (lw) return lw;
  }
  return null;
}

function immediateNext(toks, idx) {
  for (let i = idx + 1; i < toks.length; i += 1) {
    if (toks[i].punct) return null;
    const lw = lowerWord((toks[i].subs || []).join('').replaceAll('’', "'"));
    if (lw) return lw;
  }
  return null;
}

const MODAL_OR_TO = new Set([
  'to', 'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must',
  'do', "don't", "didn't", "doesn't", "won't", "can't", "wouldn't", "couldn't", "shouldn't",
  'please', "let's", 'let', 'still', 'also', 'never', 'always',
]);

const SINGULAR_SUBJ = new Set([
  'he', 'she', 'it', 'who', 'that', 'this', 'which', 'someone', 'somebody',
  'everyone', 'everybody', 'anyone', 'anybody', 'nobody', 'one', 'difference',
  'answer', 'truth', 'idea', 'spirit', 'soul', 'hope', 'memory', 'story',
  'family', 'brother', 'sister', 'mother', 'father', 'friend', 'man', 'woman',
  'child', 'kid', 'boy', 'girl', 'dog', 'cat', 'bird', 'fish', 'king', 'queen',
  'person', 'author', 'player', 'artist', 'teacher', 'student', 'doctor',
  'founder', 'writer', 'singer', 'team', 'company', 'city', 'world', 'nature',
  'power', 'beauty', 'value', 'meaning', 'heart', 'voice', 'music', 'life',
  'currently', 'already', 'really', 'actually', 'simply', 'just', 'only',
]);

const LIVES_NOUN_PREV = new Set([
  'my', 'your', 'his', 'her', 'its', 'our', 'their', 'whose',
  'many', 'several', 'few', 'some', 'more', 'most', 'all', 'both', 'other',
  'these', 'those', 'own', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine', 'ten', 'hundred', 'hundreds', 'thousand', 'thousands',
  'million', 'millions', 'billion', 'billions', 'countless', 'multiple',
  'human', 'innocent', 'real', 'daily', 'everyday', 'entire', 'whole',
  'secret', 'double', 'private', 'personal', 'busy', 'quiet', 'happy', 'happier',
  'better', 'worse', 'longer', 'shorter', 'new', 'old', 'young', 'past',
  'save', 'saved', 'saving', 'saves', 'lose', 'lost', 'losing', 'loses',
  'risk', 'risked', 'risking', 'cost', 'costs', 'costing', 'change', 'changed',
  'changing', 'changes', 'affect', 'affected', 'affecting', 'touch', 'touched',
  'take', 'took', 'taken', 'spare', 'spared', 'protect', 'protected', 'end',
  'ruin', 'ruined', 'improve', 'improved', 'transform', 'transformed',
  'claim', 'claimed', 'shape', 'shaped', 'live', 'lives', 'of', 'into',
]);

const LIVES_VERB_NEXT = new Set([
  'in', 'on', 'at', 'with', 'without', 'by', 'near', 'here', 'there',
  'for', 'through', 'under', 'above', 'below', 'between', 'among',
  'alone', 'together', 'happily', 'forever', 'peacefully', 'quietly',
  'off', 'out', 'inside', 'outside', 'across', 'around', 'within',
  'beyond', 'from', 'as', 'like', 'up', 'down', 'next', 'close',
  'far', 'deep', 'comfortably', 'freely', 'safely', 'well', 'rent',
]);

const LIVE_ADJ_PREV = new Set([
  'a', 'an', 'the', 'watch', 'watched', 'watching', 'see', 'seen', 'saw',
  'hear', 'heard', 'stream', 'streamed', 'streaming', 'broadcast', 'broadcasting',
  'go', 'going', 'went', 'stay', 'stayed', 'staying', 'is', 'was', 'are', 'were',
  'be', 'been', 'being', 'perform', 'performed', 'performing', 'played', 'on',
  'called', 'recorded', 'captured', 'aired', 'airing', 'running', 'push',
]);

const LIVE_ADJ_NEXT = new Set([
  'concert', 'show', 'shows', 'music', 'event', 'events', 'video', 'videos',
  'feed', 'feeds', 'stream', 'streams', 'streaming', 'tv', 'television', 'radio',
  'coverage', 'demo', 'demos', 'chat', 'session', 'sessions', 'audience',
  'album', 'recording', 'recordings', 'version', 'action', 'wire', 'wires',
  'ammo', 'ammunition', 'grenade', 'round', 'rounds', 'bullet', 'bait', 'birth',
  'broadcast', 'stage', 'update', 'updates', 'data', 'score', 'scores', 'news',
  'blog', 'interview', 'interviews', 'call', 'calls', 'band', 'performance',
  'performances', 'now', 'tonight', 'today', 'tomorrow', 'from', 'at', 'online',
  'site', 'app', 'preview', 'previews', 'transcript', 'captions', 'subtitle',
  'subtitles', 'translation', 'location', 'map', 'tracking', 'sports', 'match',
  'game', 'games', 'poker', 'casino', 'tv', 'audio', 'sound', 'mic', 'feed',
]);

const READ_PAST_PREV = new Set([
  'have', 'has', 'had', "haven't", "hasn't", "hadn't",
  'was', 'were', 'been', 'being', 'got', 'just', 'already', 'recently',
  'ever', 'never', 'once', 'twice', 'previously', 'finally', 'yesterday',
]);

const READ_PAST_MARKERS = new Set([
  'yesterday', 'ago', 'earlier', 'already', 'previously', 'recently',
  'before', 'once', 'last', 'morning', 'tonight', 'finished', 'completed',
]);

const LEAD_METAL_PREV = new Set([
  'pure', 'liquid', 'molten', 'solid', 'heavy', 'toxic', 'white', 'red',
  'black', 'soft', 'gray', 'grey', 'metallic', 'made', 'contains', 'containing',
  'poisoned', 'poisoning', 'free', 'based', 'pencil', 'high', 'low', 'trace',
]);

const LEAD_METAL_NEXT = new Set([
  'pipe', 'pipes', 'paint', 'weight', 'weights', 'ball', 'balls', 'bullet',
  'bullets', 'shot', 'poisoning', 'pencil', 'pencils', 'wire', 'sheet',
  'sheets', 'plate', 'plates', 'oxide', 'acid', 'solder', 'shield', 'shielding',
  'apron', 'battery', 'batteries', 'contamination', 'dust', 'fumes', 'content',
  'level', 'levels', 'crystal', 'glass', 'ore', 'ingot', 'alloy',
]);

const WIND_VERB_NEXT = new Set([
  'up', 'down', 'around', 'back', 'through', 'tightly', 'slowly', 'clock', 'watch',
]);

const TEAR_VERB_NEXT = new Set([
  'up', 'down', 'apart', 'out', 'off', 'away', 'open', 'through', 'into',
  'paper', 'page', 'pages', 'shirt', 'dress', 'letter', 'envelope', 'photo',
  'contract', 'fabric', 'cloth', 'muscle', 'ligament',
]);

const CLOSE_ADJ_PREV = new Set([
  'very', 'too', 'so', 'pretty', 'quite', 'really', 'fairly', 'rather',
  'remarkably', 'dangerously', 'uncomfortably', 'painfully', 'unusually',
  'getting', 'grew', 'grow', 'come', 'came', 'stand', 'standing', 'stay',
  'staying', 'keep', 'keeping', 'hold', 'holding', 'sit', 'sitting', 'feel',
  'felt', 'look', 'looked', 'seems', 'seemed', 'nearly', 'almost', 'super',
  'relatively', 'this', 'that', 'how', 'as', 'is', 'was', 'are', 'were', 'be',
  'a', 'an', 'the', 'my', 'your', 'his', 'her', 'our', 'their', 'not',
]);

const CLOSE_ADJ_NEXT = new Set([
  'to', 'enough', 'friend', 'friends', 'family', 'call', 'shave', 'look',
  'attention', 'eye', 'contact', 'match', 'race', 'game', 'tie', 'vote',
  'election', 'relationship', 'bond', 'copy', 'proximity', 'range', 'quarters',
  'ties', 'relative', 'relatives', 'cousin', 'sister', 'brother', 'inspection',
  'scrutiny', 'second', 'third', 'by', 'up', 'friend', 'ally', 'allies',
]);

const CLOSE_VERB_NEXT = new Set([
  'the', 'this', 'that', 'these', 'those', 'your', 'my', 'his', 'her', 'our',
  'their', 'it', 'them', 'down', 'out', 'off', 'eyes', 'door', 'doors',
  'window', 'windows', 'book', 'tab', 'tabs', 'app', 'file', 'lid', 'mouth',
  'gap', 'deal', 'account', 'store', 'shop', 'company', 'school', 'road',
  'bridge', 'gate', 'curtains', 'blinds', 'laptop', 'screen', 'menu', 'modal',
  'popup', 'dialog', 'box', 'case', 'chapter',
]);

const USE_NOUN_PREV = new Set([
  'the', 'a', 'an', 'any', 'no', 'little', 'much', 'good', 'great', 'practical',
  'full', 'wide', 'widespread', 'common', 'daily', 'heavy', 'excessive',
  'frequent', 'proper', 'safe', 'fair', 'personal', 'public', 'commercial',
  'official', 'illegal', 'unauthorized', 'intended', 'primary', 'main', 'single',
  'double', 'first', 'second', 'last', 'own', 'in', 'of', 'for', 'with',
  'without', 'make', 'makes', 'made', 'find', 'found', 'lost', 'my', 'your',
  'his', 'her', 'its', 'our', 'their', 'this', 'that',
]);

const USE_NOUN_NEXT = new Set([
  'of', 'is', 'was', 'are', 'were', 'has', 'have', 'case', 'cases', 'policy',
  'terms', 'agreement', 'tax', 'fee', 'code', 'by', 'in',
]);

const BASS_FISH_WORDS = new Set([
  'fish', 'fishing', 'lake', 'river', 'pond', 'sea', 'catch', 'caught',
  'largemouth', 'smallmouth', 'striped', 'fillet', 'grilled', 'fried', 'cook',
  'rod', 'lure', 'bait', 'boat', 'trout', 'salmon', 'carp', 'perch',
]);

const BASS_MUSIC_WORDS = new Set([
  'guitar', 'drum', 'drums', 'line', 'player', 'voice', 'singer', 'note', 'notes',
  'deep', 'heavy', 'boost', 'clef', 'treble', 'sound', 'audio', 'speaker',
  'speakers', 'sub', 'subwoofer', 'drop', 'frequency', 'frequencies', 'synth',
  'music', 'band', 'song', 'track', 'chord', 'chords', 'tone', 'tones', 'low',
]);

const MINUTE_ADJ_NEXT = new Set([
  'detail', 'details', 'fraction', 'fractions', 'difference', 'differences',
  'particle', 'particles', 'quantity', 'quantities', 'amount', 'amounts',
  'change', 'changes', 'trace', 'traces', 'scale', 'level', 'error', 'errors',
  'flaw', 'flaws', 'difference', 'speck', 'grain', 'pause', 'pauses',
]);

const DOVE_VERB_NEXT = new Set(['into', 'in', 'under', 'down', 'off', 'behind', 'across', 'through', 'for']);
const ROW_ARG_PREV = new Set([
  'heated', 'loud', 'bitter', 'fierce', 'furious', 'huge', 'major', 'big',
  'public', 'political', 'diplomatic', 'family', 'blazing', 'angry', 'noisy',
  'massive', 'fresh', 'latest',
]);

const BOW_VERB_NEXT = new Set(['down', 'low', 'out', 'deeply', 'politely', 'respectfully', 'before']);
const RESUME_NOUN_PREV = new Set(['my', 'your', 'his', 'her', 'a', 'the', 'this', 'send', 'update', 'submit', 'attach', 'upload', 'review', 'new', 'old', 'strong']);
const PRODUCE_NOUN_PREV = new Set(['fresh', 'organic', 'local', 'farm', 'raw', 'seasonal', 'local', 'quality', 'garden', 'green', 'ripe', 'sell', 'buy']);
const CONTENT_ADJ_PREV = new Set(['be', 'am', 'is', 'are', 'was', 'were', 'been', 'feel', 'felt', 'seem', 'seems', 'seemed', 'very', 'so', 'quite', 'perfectly', 'completely', 'stay', 'stays', 'stayed']);
const NOUN_DET = new Set(['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those', 'some', 'any', 'every', 'each', 'new', 'old', 'first', 'last', 'world', 'track', 'official', 'public', 'final', 'birthday', 'good', 'great', 'big', 'small', 'main', 'key', 'digital', 'video', 'web', 'online', 'written', 'audio', 'extra', 'more', 'no']);

/**
 * Returns a Misaki US phoneme override for context-sensitive English heteronyms,
 * or null if the lexicon default should be used.
 */
export function resolveHeteronym(toks, idx) {
  const t = toks[idx];
  if (!t || t.punct || !t.subs || t.subs.length !== 1) return null;
  const raw = t.subs[0].replaceAll('’', "'");
  const w = lowerWord(raw);
  if (!w) return null;

  const prev = immediatePrev(toks, idx);
  const next = immediateNext(toks, idx);
  const { words, myPos } = getCtxWords(toks, idx);
  if (myPos < 0) return null;

  switch (w) {
    case 'lives': {
      // Strong verb cue: preposition / adverb immediately after ("lives in", "lives on", "lives with")
      if (next && LIVES_VERB_NEXT.has(next)) return 'lˈɪvz';
      // Strong noun cue: possessive/quantifier/save/nine before ("nine lives", "their lives", "many lives")
      if (prev && LIVES_NOUN_PREV.has(prev)) return 'lˈIvz';
      if (isPrevIn(words, myPos, new Set(['many', 'several', 'few', 'nine', 'two', 'three', 'their', 'our', 'your', 'my', 'his', 'her', 'human', 'innocent', 'countless', 'millions', 'thousands', 'hundreds', 'save', 'saved', 'saving', 'lose', 'lost', 'risk', 'risked']), 2) && next !== 'in') {
        return 'lˈIvz';
      }
      // Strong verb cue: singular subject before ("she lives", "the difference lives")
      if (prev && SINGULAR_SUBJ.has(prev)) return 'lˈɪvz';
      if (isPrevIn(words, myPos, SINGULAR_SUBJ, 2)) return 'lˈɪvz';
      // Noun at end of clause preceded by "of" or adjective ("quality of lives", "daily lives.")
      if (next === null && prev && !MODAL_OR_TO.has(prev) && !SINGULAR_SUBJ.has(prev)) {
        return 'lˈIvz';
      }
      // Default to verb /lɪvz/ unless noun cues fired (matches everyday prose like "X lives here")
      return 'lˈɪvz';
    }

    case 'live': {
      if (prev && MODAL_OR_TO.has(prev)) return 'lˈɪv';
      if (next && LIVE_ADJ_NEXT.has(next)) return 'lˈIv';
      if (prev && LIVE_ADJ_PREV.has(prev) && next !== 'in' && next !== 'with' && next !== 'at' && next !== 'on' && next !== 'here' && next !== 'there') {
        return 'lˈIv';
      }
      if (prev === 'go' || prev === 'going' || prev === 'went' || prev === 'stream' || prev === 'streaming' || prev === 'watch' || prev === 'watched' || prev === 'watching') {
        return 'lˈIv';
      }
      if (next === 'now' || next === 'today' || next === 'tonight') return 'lˈIv';
      // Default verb /lɪv/
      return 'lˈɪv';
    }

    case 'read': {
      if (prev && MODAL_OR_TO.has(prev)) return 'ɹˈid';
      if (prev && READ_PAST_PREV.has(prev)) return 'ɹˈɛd';
      if (next === 'yesterday' || next === 'earlier' || next === 'before') return 'ɹˈɛd';
      if (clauseHas(words, READ_PAST_MARKERS) && !isPrevIn(words, myPos, new Set(['to', 'will', 'can', 'could', 'would', 'should', 'like', 'love', 'want', 'going']), 2)) {
        return 'ɹˈɛd';
      }
      return 'ɹˈid';
    }

    case 'lead': {
      if (prev && LEAD_METAL_PREV.has(prev)) return 'lˈɛd';
      if (next && LEAD_METAL_NEXT.has(next)) return 'lˈɛd';
      if (prev === 'of' && isPrevIn(words, myPos, new Set(['made', 'full', 'piece', 'bar', 'bars', 'weight', 'weights', 'block', 'sheet', 'pipes', 'pipe', 'amount', 'levels', 'traces']), 3)) {
        return 'lˈɛd';
      }
      return 'lˈid';
    }

    case 'wind': {
      if (next && WIND_VERB_NEXT.has(next)) return 'wˈInd';
      if (prev && MODAL_OR_TO.has(prev)) return 'wˈInd';
      if ((next === 'the' || next === 'a' || next === 'my' || next === 'your' || next === 'his' || next === 'her') && isNextIn(words, myPos, new Set(['clock', 'watch', 'spring', 'rope', 'wire', 'tape', 'yarn', 'thread', 'spool', 'bobbin', 'toy']), 2)) {
        return 'wˈInd';
      }
      return 'wˈɪnd';
    }

    case 'tear': {
      if (next && TEAR_VERB_NEXT.has(next)) return 'tˈɛɹ';
      if (prev && MODAL_OR_TO.has(prev)) return 'tˈɛɹ';
      if ((next === 'the' || next === 'a' || next === 'my' || next === 'your' || next === 'this' || next === 'that') && isNextIn(words, myPos, TEAR_VERB_NEXT, 2)) {
        return 'tˈɛɹ';
      }
      return 'tˈɪɹ';
    }

    case 'close': {
      if (next && CLOSE_VERB_NEXT.has(next)) return 'klˈOz';
      if (prev && MODAL_OR_TO.has(prev) && (!next || !CLOSE_ADJ_NEXT.has(next))) return 'klˈOz';
      if (next && CLOSE_ADJ_NEXT.has(next)) return 'klˈOs';
      if (prev && CLOSE_ADJ_PREV.has(prev)) return 'klˈOs';
      return 'klˈOz';
    }

    case 'use': {
      if (prev && MODAL_OR_TO.has(prev) && prev !== 'to' && !isPrevIn(words, myPos, new Set(['put', 'come', 'came', 'brought', 'open', 'ready', 'safe', 'fair']), 2)) {
        return 'jˈuz';
      }
      if (prev === 'to' && next && !['of', 'for', 'in', 'by', 'is', 'was'].includes(next)) {
        return 'jˈuz';
      }
      if (prev && USE_NOUN_PREV.has(prev)) return 'jˈus';
      if (next && USE_NOUN_NEXT.has(next)) return 'jˈus';
      return 'jˈuz';
    }

    case 'minute': {
      if (next && MINUTE_ADJ_NEXT.has(next) && !isPrevIn(words, myPos, new Set(['one', 'two', 'three', 'four', 'five', 'ten', 'fifteen', 'twenty', 'thirty', 'forty', 'fifty', 'last', 'next', 'per']), 1)) {
        return 'mInˈut';
      }
      return 'mˈɪnət';
    }

    case 'bow': {
      if (next && BOW_VERB_NEXT.has(next)) return 'bˈW';
      if (prev && (MODAL_OR_TO.has(prev) || prev === 'deep' || prev === 'low' || prev === 'final')) return 'bˈW';
      if (prev === 'a' && isPrevIn(words, myPos, new Set(['take', 'took', 'taking', 'give', 'gave']), 2)) return 'bˈW';
      if (prev === 'the' && isNextIn(words, myPos, new Set(['ship', 'boat', 'vessel', 'yacht']), 2)) return 'bˈW';
      return 'bˈO';
    }

    case 'bass': {
      if (clauseHas(words, BASS_FISH_WORDS)) return 'bˈæs';
      if (clauseHas(words, BASS_MUSIC_WORDS)) return 'bˈAs';
      return 'bˈAs';
    }

    case 'dove': {
      if (next && DOVE_VERB_NEXT.has(next)) return 'dˈOv';
      if (prev && new Set(['he', 'she', 'it', 'they', 'we', 'i', 'you', 'who', 'quickly', 'suddenly', 'straight', 'right', 'just', 'immediately']).has(prev)) {
        return 'dˈOv';
      }
      return 'dˈʌv';
    }

    case 'row': {
      if (prev && ROW_ARG_PREV.has(prev)) return 'ɹˈW';
      if (next === 'over' || next === 'about' || next === 'erupted') return 'ɹˈW';
      return 'ɹˈO';
    }

    case 'record': {
      if (prev && MODAL_OR_TO.has(prev)) return 'ɹəkˈɔɹd';
      if (next && new Set(['it', 'this', 'that', 'everything', 'audio', 'video', 'voice', 'music', 'live', 'your', 'my', 'our', 'his', 'her', 'their']).has(next) && !isPrevIn(words, myPos, NOUN_DET, 1)) {
        return 'ɹəkˈɔɹd';
      }
      return 'ɹˈɛkəɹd';
    }

    case 'present': {
      if (prev && MODAL_OR_TO.has(prev)) return 'pɹəzˈɛnt';
      if (next && new Set(['the', 'a', 'an', 'our', 'his', 'her', 'their', 'my', 'your', 'this', 'these', 'findings', 'results', 'evidence', 'data', 'report', 'plan', 'case', 'idea', 'ideas', 'award']).has(next) && !isPrevIn(words, myPos, NOUN_DET, 1)) {
        return 'pɹəzˈɛnt';
      }
      return 'pɹˈɛzᵊnt';
    }

    case 'object': {
      if (prev && MODAL_OR_TO.has(prev)) return 'əbʤˈɛkt';
      if (next === 'to' || prev === 'strongly') return 'əbʤˈɛkt';
      return 'ˈɑbʤəkt';
    }

    case 'project': {
      if (prev && MODAL_OR_TO.has(prev)) return 'pɹəʤˈɛkt';
      if (next === 'onto' || next === 'into') return 'pɹəʤˈɛkt';
      return 'pɹˈɑʤˌɛkt';
    }

    case 'content': {
      if (next === 'with' || (prev && CONTENT_ADJ_PREV.has(prev))) return 'kəntˈɛnt';
      return 'kˈɑntɛnt';
    }

    case 'produce': {
      if (prev && PRODUCE_NOUN_PREV.has(prev)) return 'pɹˈOdus';
      if (next && new Set(['aisle', 'section', 'stand', 'market', 'department']).has(next)) return 'pɹˈOdus';
      return 'pɹədˈus';
    }

    case 'resume': {
      if (prev && RESUME_NOUN_PREV.has(prev)) return 'ɹˈɛzəmˌA';
      if (next && new Set(['builder', 'review', 'template', 'templates', 'format', 'tips', 'writing']).has(next)) return 'ɹˈɛzəmˌA';
      return 'ɹəzˈum';
    }

    case 'refuse': {
      if (prev && new Set(['household', 'solid', 'toxic', 'organic', 'industrial', 'municipal', 'garden', 'dump', 'collect']).has(prev)) {
        return 'ɹˈɛfjus';
      }
      return 'ɹəfjˈuz';
    }

    case 'desert': {
      if (prev && MODAL_OR_TO.has(prev)) return 'dəzˈɜɹt';
      if (next && new Set(['him', 'her', 'them', 'me', 'us', 'the', 'post', 'posts']).has(next) && !isPrevIn(words, myPos, NOUN_DET, 1)) {
        return 'dəzˈɜɹt';
      }
      return 'dˈɛzəɹt';
    }

    case 'polish': {
      if (raw[0] === 'P' && raw !== 'POLISH') return 'pˈOlɪʃ';
      return 'pˈɑlɪʃ';
    }

    default:
      return null;
  }
}
