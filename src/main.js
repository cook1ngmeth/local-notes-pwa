import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '@phosphor-icons/web/regular';
import './styles.css';

const STORAGE_KEY = 'local-notes-v1';
const DB_NAME = 'local-notes-db';
const DB_VERSION = 1;
const NOTE_STORE = 'notes';

const elements = {
  notesView: document.querySelector('#notes-view'),
  editorView: document.querySelector('#editor-view'),
  notesGrid: document.querySelector('#notes-grid'),
  emptyState: document.querySelector('#empty-state'),
  createButton: document.querySelector('#create-note'),
  backButton: document.querySelector('#back-button'),
  deleteButton: document.querySelector('#delete-note'),
  title: document.querySelector('#note-title'),
  body: document.querySelector('#note-body'),
  saveStatus: document.querySelector('#save-status'),
  updatedAt: document.querySelector('#updated-at'),
  wordCount: document.querySelector('#word-count'),
  confirmDialog: document.querySelector('#confirm-dialog'),
};

let notes = [];
let activeId = null;
let saveTimer;
let readingPositionTimer;
let database = null;

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(NOTE_STORE)) {
        request.result.createObjectStore(NOTE_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to open note storage'));
  });
}

function readAllFromDatabase() {
  return new Promise((resolve, reject) => {
    const request = database.transaction(NOTE_STORE, 'readonly').objectStore(NOTE_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error('Unable to read note storage'));
  });
}

function writeNoteToDatabase(note) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(NOTE_STORE, 'readwrite');
    transaction.objectStore(NOTE_STORE).put(note);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Unable to save note'));
  });
}

function deleteNoteFromDatabase(id) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(NOTE_STORE, 'readwrite');
    transaction.objectStore(NOTE_STORE).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Unable to delete note'));
  });
}

function readLegacyNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

async function loadNotes() {
  const legacyNotes = readLegacyNotes();

  try {
    database = await openDatabase();
    const savedNotes = await readAllFromDatabase();
    if (savedNotes.length) return savedNotes;

    if (legacyNotes.length) {
      await Promise.all(legacyNotes.map((note) => writeNoteToDatabase(note)));
      localStorage.removeItem(STORAGE_KEY);
    }
    return legacyNotes;
  } catch {
    database = null;
    return legacyNotes;
  }
}

function createNote(title = '', body = '') {
  const now = Date.now();
  const id = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return { id, title, body, readingPosition: 0, createdAt: now, updatedAt: now };
}

async function saveNote(note) {
  if (database) {
    try {
      await writeNoteToDatabase(note);
      return;
    } catch {
      database = null;
    }
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    elements.saveStatus.textContent = 'Storage full';
  }
}

async function removeNote(id) {
  if (database) {
    try {
      await deleteNoteFromDatabase(id);
      return;
    } catch {
      database = null;
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    elements.saveStatus.textContent = 'Storage full';
  }
}

function activeNote() {
  return notes.find((note) => note.id === activeId);
}

function noteLabel(note) {
  return note.title.trim() || note.body.trim().split(/\n/)[0] || 'Untitled';
}

function notePreview(note) {
  return note.body.trim().replace(/\s+/g, ' ') || 'No additional text';
}

function formatCardDate(timestamp) {
  const date = new Date(timestamp);
  const currentYear = new Date().getFullYear();
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== currentYear ? { year: 'numeric' } : {}),
  });
}

function renderNotes() {
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
  elements.notesGrid.replaceChildren();
  elements.emptyState.hidden = sorted.length > 0;

  sorted.forEach((note) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'note-card';
    card.setAttribute('aria-label', `Open ${noteLabel(note)}`);

    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = noteLabel(note);

    const preview = document.createElement('span');
    preview.className = 'card-preview';
    preview.textContent = notePreview(note);

    const date = document.createElement('time');
    date.className = 'card-date';
    date.dateTime = new Date(note.updatedAt).toISOString();
    date.textContent = formatCardDate(note.updatedAt);

    card.append(title, preview, date);
    card.addEventListener('click', () => openNote(note.id));
    elements.notesGrid.append(card);
  });
}

function updateMeta(note) {
  const wordCount = note.body.trim() ? note.body.trim().split(/\s+/).length : 0;
  elements.wordCount.textContent = `${wordCount} ${wordCount === 1 ? 'word' : 'words'}`;
  elements.updatedAt.dateTime = new Date(note.updatedAt).toISOString();
  elements.updatedAt.textContent = `Edited ${new Date(note.updatedAt).toLocaleString([], {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  })}`;
}

function openNote(id) {
  activeId = id;
  const note = activeNote();
  if (!note) return;
  elements.title.value = note.title;
  elements.body.value = note.body;
  elements.notesView.hidden = true;
  elements.editorView.hidden = false;
  updateMeta(note);
  history.replaceState({ noteId: id }, '', `#note/${id}`);
  window.scrollTo(0, 0);
  window.requestAnimationFrame(() => {
    elements.body.scrollTop = note.readingPosition || 0;
  });
  elements.title.focus();
}

function showNotes() {
  flushSave();
  activeId = null;
  elements.editorView.hidden = true;
  elements.notesView.hidden = false;
  history.replaceState({}, '', window.location.pathname);
  renderNotes();
}

function addNote() {
  const note = createNote();
  notes.push(note);
  saveNote(note);
  openNote(note.id);
}

function queueSave() {
  const note = activeNote();
  if (!note) return;
  note.title = elements.title.value;
  note.body = elements.body.value;
  note.updatedAt = Date.now();
  elements.saveStatus.textContent = 'Saving...';
  updateMeta(note);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    await saveNote(note);
    elements.saveStatus.textContent = 'Saved locally';
  }, 250);
}

function replaceDashBreaks() {
  const before = elements.body.value;
  if (!before.includes('---')) return;

  const start = elements.body.selectionStart ?? before.length;
  const end = elements.body.selectionEnd ?? start;
  const after = before.replace(/---/g, '\n');
  const normalizedStart = before.slice(0, start).replace(/---/g, '\n').length;
  const normalizedEnd = before.slice(0, end).replace(/---/g, '\n').length;

  elements.body.value = after;
  elements.body.setSelectionRange(normalizedStart, normalizedEnd);
}

function flushSave() {
  clearTimeout(saveTimer);
  clearTimeout(readingPositionTimer);
  const note = activeNote();
  if (!note) return;
  note.title = elements.title.value;
  note.body = elements.body.value;
  note.readingPosition = elements.body.scrollTop;
  saveNote(note);
  elements.saveStatus.textContent = 'Saved locally';
}

function queueReadingPositionSave() {
  const note = activeNote();
  if (!note) return;
  note.readingPosition = elements.body.scrollTop;
  clearTimeout(readingPositionTimer);
  readingPositionTimer = window.setTimeout(() => saveNote(note), 150);
}

async function deleteNote() {
  const note = activeNote();
  if (!note) return;
  let confirmed;

  if (typeof elements.confirmDialog.showModal === 'function') {
    elements.confirmDialog.showModal();
    confirmed = await new Promise((resolve) => {
      elements.confirmDialog.addEventListener('close', () => {
        resolve(elements.confirmDialog.returnValue === 'confirm');
      }, { once: true });
    });
  } else {
    confirmed = window.confirm('Delete this note? This cannot be undone.');
  }

  if (!confirmed) return;
  notes = notes.filter((item) => item.id !== activeId);
  await removeNote(note.id);
  showNotes();
}

elements.createButton.addEventListener('click', addNote);
elements.backButton.addEventListener('click', showNotes);
elements.deleteButton.addEventListener('click', deleteNote);
elements.title.addEventListener('input', queueSave);
elements.body.addEventListener('input', () => {
  replaceDashBreaks();
  queueSave();
});
elements.body.addEventListener('scroll', queueReadingPositionSave, { passive: true });

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && activeId) showNotes();
});

window.addEventListener('beforeunload', flushSave);

async function init() {
  notes = await loadNotes();
  if (!notes.length && !localStorage.getItem(`${STORAGE_KEY}-initialized`)) {
    const welcomeNote = createNote('A quiet place to think', 'Everything you write stays in this browser. Your notes save automatically and remain available offline.');
    notes = [welcomeNote];
    await saveNote(welcomeNote);
    localStorage.setItem(`${STORAGE_KEY}-initialized`, 'true');
  }
  renderNotes();
}

init();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
