import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@phosphor-icons/web/regular';
import './styles.css';

const STORAGE_KEY = 'local-notes-v1';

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

let notes = loadNotes();
let activeId = null;
let saveTimer;

if (!notes.length && !localStorage.getItem(`${STORAGE_KEY}-initialized`)) {
  notes = [createNote('A quiet place to think', 'Everything you write stays in this browser. Your notes save automatically and remain available offline.')];
  persist();
  localStorage.setItem(`${STORAGE_KEY}-initialized`, 'true');
}

function loadNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function createNote(title = '', body = '') {
  const now = Date.now();
  const id = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return { id, title, body, createdAt: now, updatedAt: now };
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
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
  persist();
  openNote(note.id);
}

function queueSave() {
  const note = activeNote();
  if (!note) return;
  note.title = elements.title.value;
  note.body = elements.body.value;
  note.updatedAt = Date.now();
  elements.saveStatus.textContent = 'Saving…';
  updateMeta(note);
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    persist();
    elements.saveStatus.textContent = 'Saved locally';
  }, 250);
}

function flushSave() {
  clearTimeout(saveTimer);
  const note = activeNote();
  if (!note) return;
  note.title = elements.title.value;
  note.body = elements.body.value;
  persist();
  elements.saveStatus.textContent = 'Saved locally';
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
  persist();
  showNotes();
}

elements.createButton.addEventListener('click', addNote);
elements.backButton.addEventListener('click', showNotes);
elements.deleteButton.addEventListener('click', deleteNote);
elements.title.addEventListener('input', queueSave);
elements.body.addEventListener('input', queueSave);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && activeId) showNotes();
});

window.addEventListener('beforeunload', flushSave);

renderNotes();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
