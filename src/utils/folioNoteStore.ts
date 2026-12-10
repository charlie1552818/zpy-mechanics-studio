const STORAGE_KEY = 'exam_studio_folio_notes_v1';

export interface FolioNoteState {
  checked: Record<string, boolean>;
  notes: Record<string, string>;
}

const listeners = new Set<() => void>();

export function loadFolioNotes(): FolioNoteState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { checked: {}, notes: {} };
    const parsed = JSON.parse(raw) as Partial<FolioNoteState>;
    return {
      checked: parsed && typeof parsed.checked === 'object' && parsed.checked ? parsed.checked : {},
      notes: parsed && typeof parsed.notes === 'object' && parsed.notes ? parsed.notes : {},
    };
  } catch {
    return { checked: {}, notes: {} };
  }
}

function saveFolioNotes(next: FolioNoteState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  listeners.forEach((fn) => fn());
}

export function toggleFolioChecked(id: string): FolioNoteState {
  const cur = loadFolioNotes();
  const next: FolioNoteState = {
    checked: { ...cur.checked, [id]: !cur.checked[id] },
    notes: cur.notes,
  };
  saveFolioNotes(next);
  return next;
}

export function markFolioChecked(id: string): FolioNoteState {
  const cur = loadFolioNotes();
  if (cur.checked[id]) return cur;
  const next: FolioNoteState = {
    checked: { ...cur.checked, [id]: true },
    notes: cur.notes,
  };
  saveFolioNotes(next);
  return next;
}

export function updateFolioNote(id: string, text: string): FolioNoteState {
  const cur = loadFolioNotes();
  const next: FolioNoteState = {
    checked: cur.checked,
    notes: { ...cur.notes, [id]: text },
  };
  saveFolioNotes(next);
  return next;
}

export function subscribeFolioNotes(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
