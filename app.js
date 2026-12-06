if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js');
}

const STORAGE_KEY = 'flashcards_app_v1';
const CHUCKLE_KEY = 'flashcards_chuckle_v1';

const DEFAULT_DECK = {
  title: 'Sample Deck',
  cards: [
    { term: 'Mitochondria', definition: 'The powerhouse of the cell', image: '' },
    { term: 'Photosynthesis', definition: 'Process by which plants convert light energy into chemical energy', image: '' },
    { term: 'Osmosis', definition: 'Movement of water across a semipermeable membrane', image: '' }
  ]
};

let deck = loadDeck();
let order = deck.cards.map((_, i) => i);
let missed = [];
let currentIndex = 0;
let isFlipped = false;
let isShuffled = false;
let isComplete = false;
let chuckleMode = loadChuckleMode();

const deckTitleInput = document.getElementById('deckTitle');
const settingsMenu = document.getElementById('settingsMenu');
const chuckleToggle = document.getElementById('chuckleToggle');
const importBtn = document.getElementById('importBtn');
const emptyImportBtn = document.getElementById('emptyImportBtn');
const exportBtn = document.getElementById('exportBtn');
const editBtn = document.getElementById('editBtn');
const fileInput = document.getElementById('fileInput');

const progressFill = document.getElementById('progressFill');
const counterEl = document.getElementById('counter');
const cardContainer = document.getElementById('cardContainer');
const emptyState = document.getElementById('emptyState');
const completeState = document.getElementById('completeState');
const studyAgainBtn = document.getElementById('studyAgainBtn');
const flashcard = document.getElementById('flashcard');
const cardTerm = document.getElementById('cardTerm');
const cardDef = document.getElementById('cardDef');
const cardImage = document.getElementById('cardImage');

const gradeControls = document.getElementById('gradeControls');
const missBtn = document.getElementById('missBtn');
const knowBtn = document.getElementById('knowBtn');

const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const shuffleBtn = document.getElementById('shuffleBtn');

const confettiCanvas = document.getElementById('confettiCanvas');

const editorDialog = document.getElementById('editorDialog');
const closeDialogBtn = document.getElementById('closeDialogBtn');
const editorList = document.getElementById('editorList');
const addCardBtn = document.getElementById('addCardBtn');
const saveCardsBtn = document.getElementById('saveCardsBtn');

function loadDeck() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.cards)) {
        return {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : 'Flashcards',
          cards: parsed.cards
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return structuredClone(DEFAULT_DECK);
}

function loadChuckleMode() {
  try {
    return localStorage.getItem(CHUCKLE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveChuckleMode(enabled) {
  try {
    localStorage.setItem(CHUCKLE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function saveDeck() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(deck));
  } catch {
    // Ignore storage errors
  }
}

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseTesticle(text) {
  const lines = text.split(/\r?\n/);
  const cards = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const [rawTerm = '', rawDefinition = '', image = ''] = parseCsvLine(line);
    const term = rawTerm.replace(/\\n/g, '\n');
    const definition = rawDefinition.replace(/\\n/g, '\n');
    if (!term && !definition) continue;

    cards.push({ term, definition, image });
  }

  return cards;
}

function escapeCsvField(value) {
  const str = String(value ?? '').replace(/\r?\n/g, '\\n');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function serializeTesticle(cards) {
  return cards
    .map((card) => {
      const cols = [escapeCsvField(card.term), escapeCsvField(card.definition)];
      if (card.image && card.image.trim()) {
        cols.push(escapeCsvField(card.image.trim()));
      }
      return cols.join(', ');
    })
    .join('\n');
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function resetOrder() {
  order = deck.cards.map((_, i) => i);
  if (isShuffled) shuffleArray(order);
  missed = [];
  currentIndex = 0;
  isFlipped = false;
  isComplete = false;
}

function updateGradeVisibility(show) {
  gradeControls.classList.toggle('is-visible', show);
  gradeControls.setAttribute('aria-hidden', String(!show));
  missBtn.tabIndex = show ? 0 : -1;
  knowBtn.tabIndex = show ? 0 : -1;
}

function render() {
  deckTitleInput.value = deck.title;
  const total = order.length;

  if (total === 0) {
    cardContainer.hidden = true;
    completeState.hidden = true;
    emptyState.hidden = false;
    updateGradeVisibility(false);
    counterEl.textContent = '0 / 0';
    progressFill.style.width = '0%';
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    shuffleBtn.disabled = true;
    exportBtn.disabled = true;
    return;
  }

  emptyState.hidden = true;
  shuffleBtn.disabled = false;
  exportBtn.disabled = false;

  if (isComplete) {
    cardContainer.hidden = true;
    completeState.hidden = false;
    updateGradeVisibility(false);
    counterEl.textContent = `${total} / ${total}`;
    progressFill.style.width = '100%';
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    return;
  }

  cardContainer.hidden = false;
  completeState.hidden = true;

  const card = deck.cards[order[currentIndex]];
  cardTerm.textContent = card.term;
  cardDef.textContent = card.definition;

  if (card.image && card.image.trim()) {
    cardImage.src = card.image.trim();
    cardImage.alt = card.term || 'Flashcard image';
    cardImage.hidden = false;
  } else {
    cardImage.removeAttribute('src');
    cardImage.alt = '';
    cardImage.hidden = true;
  }

  flashcard.classList.toggle('is-flipped', isFlipped);
  flashcard.setAttribute('aria-pressed', String(isFlipped));
  updateGradeVisibility(isFlipped);

  counterEl.textContent = `${currentIndex + 1} / ${total}`;
  progressFill.style.width = `${((currentIndex + 1) / total) * 100}%`;

  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === total - 1;
}

function flipCard() {
  if (order.length === 0 || isComplete) return;
  isFlipped = !isFlipped;
  flashcard.classList.toggle('is-flipped', isFlipped);
  flashcard.setAttribute('aria-pressed', String(isFlipped));
  updateGradeVisibility(isFlipped);
}

let audioCtx = null;

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) audioCtx = new AudioContextClass();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playCorrectChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 987.77, start: 0, duration: 0.11, gain: 0.16 },     // B5
      { freq: 1318.51, start: 0.085, duration: 0.32, gain: 0.2 }  // E6
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.duration + 0.02);
    }
  } catch {
    // Ignore audio errors
  }
}

function playSantaChuckle() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const bursts = [
      { start: 0, freq: 142, endFreq: 122, duration: 0.13 },
      { start: 0.17, freq: 132, endFreq: 112, duration: 0.13 },
      { start: 0.34, freq: 122, endFreq: 98, duration: 0.19 }
    ];

    for (const b of bursts) {
      const t0 = now + b.start;

      // Deep warm baritone "Ho" formant
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(b.endFreq, t0 + b.duration);

      const formant = ctx.createBiquadFilter();
      formant.type = 'lowpass';
      formant.frequency.setValueAtTime(520, t0);
      formant.Q.setValueAtTime(2.8, t0);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, t0);
      voiceGain.gain.exponentialRampToValueAtTime(0.24, t0 + 0.025);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, t0 + b.duration);

      osc.connect(formant);
      formant.connect(voiceGain);
      voiceGain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + b.duration + 0.02);

      // Breathy "H-" puff at onset
      const noiseLen = Math.floor(ctx.sampleRate * 0.05);
      const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const breathFilter = ctx.createBiquadFilter();
      breathFilter.type = 'bandpass';
      breathFilter.frequency.setValueAtTime(850, t0);
      breathFilter.Q.setValueAtTime(1.5, t0);

      const breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.09, t0);
      breathGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);

      noise.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(ctx.destination);
      noise.start(t0);
    }
  } catch {
    // Ignore audio errors
  }
}

function gradeCard(correct) {
  if (order.length === 0 || isComplete || !isFlipped) return;

  if (correct) {
    if (chuckleMode) {
      playSantaChuckle();
    } else {
      playCorrectChime();
    }
  }

  const cardIdx = order[currentIndex];
  if (!correct && !missed.includes(cardIdx)) {
    missed.push(cardIdx);
  }

  currentIndex++;
  isFlipped = false;

  if (currentIndex >= order.length) {
    if (missed.length > 0) {
      order = [...missed];
      if (isShuffled) shuffleArray(order);
      missed = [];
      currentIndex = 0;
      render();
    } else {
      isComplete = true;
      render();
      launchConfetti();
    }
    return;
  }

  render();
}

function goPrev() {
  if (isComplete || currentIndex <= 0) return;
  currentIndex--;
  isFlipped = false;
  render();
}

function goNext() {
  if (isComplete || currentIndex >= order.length - 1) return;
  currentIndex++;
  isFlipped = false;
  render();
}

function toggleShuffle() {
  isShuffled = !isShuffled;
  shuffleBtn.setAttribute('aria-pressed', String(isShuffled));
  resetOrder();
  render();
}

function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = confettiCanvas.getContext('2d');
  if (!ctx) return;

  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const colors = ['#4255ff', '#188038', '#fbbc04', '#d93025', '#9334e6', '#00acc1'];
  const pieces = Array.from({ length: 120 }, () => ({
    x: Math.random() * confettiCanvas.width,
    y: -20 - Math.random() * confettiCanvas.height * 0.4,
    w: 7 + Math.random() * 6,
    h: 5 + Math.random() * 5,
    vx: (Math.random() - 0.5) * 4,
    vy: 3 + Math.random() * 4,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.2,
    color: colors[Math.floor(Math.random() * colors.length)]
  }));

  const start = performance.now();
  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    let active = false;
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.rot += p.vRot;

      if (p.y < confettiCanvas.height + 20) active = true;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }

    if (active && elapsed < 4000) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  requestAnimationFrame(frame);
}

function exportDeck() {
  if (deck.cards.length === 0) return;
  const content = serializeTesticle(deck.cards);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = (deck.title.trim() || 'flashcards').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();

  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.testicle`;
  a.click();
  URL.revokeObjectURL(url);
}

function handleFileImport(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const cards = parseTesticle(String(reader.result || ''));
    const baseName = file.name.replace(/\.(testicle|txt)$/i, '').replace(/[_-]+/g, ' ').trim();
    deck = {
      title: baseName || 'Imported Deck',
      cards
    };
    saveDeck();
    resetOrder();
    render();
  };
  reader.readAsText(file);
  fileInput.value = '';
}

const supportsFieldSizing = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');

function autoSizeTextarea(el) {
  if (supportsFieldSizing) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(44, el.scrollHeight)}px`;
}

function renumberEditorCards() {
  const cards = editorList.querySelectorAll('.editor-card');
  cards.forEach((cardEl, idx) => {
    const numEl = cardEl.querySelector('.editor-card-num');
    if (numEl) numEl.textContent = String(idx + 1);
  });
}

function createEditorRow(card = { term: '', definition: '', image: '' }, index = 0) {
  const cardEl = document.createElement('div');
  cardEl.className = 'editor-card';

  // Header
  const header = document.createElement('div');
  header.className = 'editor-card-header';

  const numEl = document.createElement('span');
  numEl.className = 'editor-card-num';
  numEl.textContent = String(index + 1);

  const actions = document.createElement('div');
  actions.className = 'editor-card-actions';

  const upBtn = document.createElement('button');
  upBtn.type = 'button';
  upBtn.className = 'btn-card-action';
  upBtn.setAttribute('aria-label', 'Move card up');
  upBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>';
  upBtn.addEventListener('click', () => {
    const prev = cardEl.previousElementSibling;
    if (prev) {
      editorList.insertBefore(cardEl, prev);
      renumberEditorCards();
    }
  });

  const downBtn = document.createElement('button');
  downBtn.type = 'button';
  downBtn.className = 'btn-card-action';
  downBtn.setAttribute('aria-label', 'Move card down');
  downBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  downBtn.addEventListener('click', () => {
    const next = cardEl.nextElementSibling;
    if (next) {
      editorList.insertBefore(next, cardEl);
      renumberEditorCards();
    }
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'btn-card-action btn-delete';
  deleteBtn.setAttribute('aria-label', 'Delete card');
  deleteBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
  deleteBtn.addEventListener('click', () => {
    cardEl.remove();
    renumberEditorCards();
  });

  actions.append(upBtn, downBtn, deleteBtn);
  header.append(numEl, actions);

  // Body
  const body = document.createElement('div');
  body.className = 'editor-card-body';

  // Term field
  const termField = document.createElement('div');
  termField.className = 'editor-field';
  const termInput = document.createElement('textarea');
  termInput.className = 'editor-textarea';
  termInput.rows = 1;
  termInput.placeholder = 'Enter term';
  termInput.value = card.term;
  termInput.setAttribute('aria-label', 'Term');
  termInput.addEventListener('input', () => autoSizeTextarea(termInput));
  const termLabel = document.createElement('span');
  termLabel.className = 'field-label';
  termLabel.textContent = 'TERM';
  termField.append(termInput, termLabel);

  // Definition field
  const defField = document.createElement('div');
  defField.className = 'editor-field';
  const defInput = document.createElement('textarea');
  defInput.className = 'editor-textarea';
  defInput.rows = 1;
  defInput.placeholder = 'Enter definition';
  defInput.value = card.definition;
  defInput.setAttribute('aria-label', 'Definition');
  defInput.addEventListener('input', () => autoSizeTextarea(defInput));
  const defLabel = document.createElement('span');
  defLabel.className = 'field-label';
  defLabel.textContent = 'DEFINITION';
  defField.append(defInput, defLabel);

  // Image tile + collapsible URL input
  const imageTile = document.createElement('button');
  imageTile.type = 'button';
  imageTile.className = 'image-tile';
  imageTile.setAttribute('aria-label', 'Add or edit image URL');

  const urlRow = document.createElement('div');
  urlRow.className = 'image-url-row';
  urlRow.hidden = !card.image;

  const imgInput = document.createElement('input');
  imgInput.type = 'url';
  imgInput.className = 'image-url-input';
  imgInput.placeholder = 'Paste image URL...';
  imgInput.value = card.image;
  imgInput.setAttribute('aria-label', 'Image URL');

  function updateImageTile() {
    const url = imgInput.value.trim();
    if (url) {
      imageTile.innerHTML = '';
      const thumb = document.createElement('img');
      thumb.src = url;
      thumb.alt = '';
      thumb.addEventListener('error', () => {
        imageTile.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>Image</span>';
      });
      imageTile.appendChild(thumb);
    } else {
      imageTile.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>Image</span>';
    }
  }

  updateImageTile();
  imageTile.addEventListener('click', () => {
    urlRow.hidden = !urlRow.hidden;
    if (!urlRow.hidden) imgInput.focus();
  });
  imgInput.addEventListener('input', updateImageTile);
  urlRow.appendChild(imgInput);

  body.append(termField, defField, imageTile);
  cardEl.append(header, body, urlRow);
  return cardEl;
}

function openEditor() {
  const frag = document.createDocumentFragment();
  if (deck.cards.length === 0) {
    frag.appendChild(createEditorRow(undefined, 0));
  } else {
    deck.cards.forEach((card, i) => {
      frag.appendChild(createEditorRow(card, i));
    });
  }
  editorList.replaceChildren(frag);
  editorDialog.showModal();

  if (!supportsFieldSizing) {
    requestAnimationFrame(() => {
      const textareas = Array.from(editorList.querySelectorAll('.editor-textarea'));
      const heights = textareas.map((el) => Math.max(44, el.scrollHeight));
      textareas.forEach((el, i) => {
        el.style.height = `${heights[i]}px`;
      });
    });
  }
}

function saveEditor() {
  const cardEls = editorList.querySelectorAll('.editor-card');
  const nextCards = [];

  for (const cardEl of cardEls) {
    const [termInput, defInput] = cardEl.querySelectorAll('.editor-textarea');
    const imgInput = cardEl.querySelector('.image-url-input');
    const term = termInput.value.trim();
    const definition = defInput.value.trim();
    const image = imgInput.value.trim();
    if (term || definition) {
      nextCards.push({ term, definition, image });
    }
  }

  deck.cards = nextCards;
  saveDeck();
  resetOrder();
  render();
  editorDialog.close();
}

// Event listeners
deckTitleInput.addEventListener('input', () => {
  deck.title = deckTitleInput.value;
  saveDeck();
});

chuckleToggle.checked = chuckleMode;
chuckleToggle.addEventListener('change', () => {
  chuckleMode = chuckleToggle.checked;
  saveChuckleMode(chuckleMode);
  if (chuckleMode) playSantaChuckle();
});

importBtn.addEventListener('click', () => {
  settingsMenu.hidePopover?.();
  fileInput.click();
});
emptyImportBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', handleFileImport);
exportBtn.addEventListener('click', () => {
  settingsMenu.hidePopover?.();
  exportDeck();
});
editBtn.addEventListener('click', openEditor);

flashcard.addEventListener('click', flipCard);
missBtn.addEventListener('click', () => gradeCard(false));
knowBtn.addEventListener('click', () => gradeCard(true));
studyAgainBtn.addEventListener('click', () => {
  resetOrder();
  render();
});

prevBtn.addEventListener('click', goPrev);
nextBtn.addEventListener('click', goNext);
shuffleBtn.addEventListener('click', toggleShuffle);

addCardBtn.addEventListener('click', () => {
  const cardEl = createEditorRow();
  editorList.appendChild(cardEl);
  renumberEditorCards();
  cardEl.querySelector('.editor-textarea')?.focus();
});

saveCardsBtn.addEventListener('click', saveEditor);
closeDialogBtn.addEventListener('click', () => editorDialog.close());

// Fallback for browsers without <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  let pressedOutside = false;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  editorDialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e, editorDialog);
  });
  editorDialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e, editorDialog)) {
      editorDialog.close();
    }
  });
}

document.addEventListener('keydown', (e) => {
  if (editorDialog.open) return;
  const active = document.activeElement;
  const tag = active?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space') {
    if (tag === 'BUTTON' && active !== flashcard) return;
    e.preventDefault();
    flipCard();
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault();
    goPrev();
  } else if (e.code === 'ArrowRight') {
    e.preventDefault();
    goNext();
  }
});

cardImage.addEventListener('error', () => {
  cardImage.hidden = true;
});

render();
