const STORAGE_KEY = 'flashcards_app_v1';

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

const deckTitleInput = document.getElementById('deckTitle');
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

    const [term = '', definition = '', image = ''] = parseCsvLine(line);
    if (!term && !definition) continue;

    cards.push({ term, definition, image });
  }

  return cards;
}

function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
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

function gradeCard(correct) {
  if (order.length === 0 || isComplete || !isFlipped) return;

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

function createEditorRow(card = { term: '', definition: '', image: '' }) {
  const row = document.createElement('div');
  row.className = 'editor-row';

  const termInput = document.createElement('input');
  termInput.type = 'text';
  termInput.placeholder = 'Term';
  termInput.value = card.term;
  termInput.setAttribute('aria-label', 'Term');

  const defInput = document.createElement('input');
  defInput.type = 'text';
  defInput.placeholder = 'Definition';
  defInput.value = card.definition;
  defInput.setAttribute('aria-label', 'Definition');

  const imgInput = document.createElement('input');
  imgInput.type = 'url';
  imgInput.placeholder = 'Image URL (optional)';
  imgInput.value = card.image;
  imgInput.setAttribute('aria-label', 'Image URL');

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'btn-remove';
  removeBtn.textContent = '×';
  removeBtn.setAttribute('aria-label', 'Remove card');
  removeBtn.addEventListener('click', () => row.remove());

  row.append(termInput, defInput, imgInput, removeBtn);
  return row;
}

function openEditor() {
  editorList.innerHTML = '';
  if (deck.cards.length === 0) {
    editorList.appendChild(createEditorRow());
  } else {
    for (const card of deck.cards) {
      editorList.appendChild(createEditorRow(card));
    }
  }
  editorDialog.showModal();
}

function saveEditor() {
  const rows = editorList.querySelectorAll('.editor-row');
  const nextCards = [];

  for (const row of rows) {
    const [termInput, defInput, imgInput] = row.querySelectorAll('input');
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

importBtn.addEventListener('click', () => fileInput.click());
emptyImportBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', handleFileImport);
exportBtn.addEventListener('click', exportDeck);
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
  const row = createEditorRow();
  editorList.appendChild(row);
  row.querySelector('input')?.focus();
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
