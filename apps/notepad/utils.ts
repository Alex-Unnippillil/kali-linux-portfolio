export type Note = {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
};

// Apply only edits made since this tab last saved. A later edit elsewhere
// takes precedence over a stale delete. Competing drafts keep separate IDs.
export function reconcileNotes(
  baseline: Note[], local: Note[], stored: Note[], activeId: string, newId: () => string,
) {
  const original = new Map(baseline.map(note => [note.id, note]));
  const drafts = new Map(local.map(note => [note.id, note]));
  const result = new Map(stored.map(note => [note.id, note]));
  const same = (a: Note, b: Note | undefined) =>
    a.title === b?.title && a.content === b.content;
  let selected = activeId;
  let notice = '';
  let comparison: [string, string] | null = null;
  for (const note of baseline) {
    if (drafts.has(note.id) || !result.has(note.id)) continue;
    if (same(note, result.get(note.id))) result.delete(note.id);
    else notice = 'Kept a newer version of the note you deleted. Review it before deleting again.';
  }
  for (const draft of local) {
    const prior = original.get(draft.id);
    const current = result.get(draft.id);
    if ((prior && same(draft, prior)) || same(draft, current)) continue;
    if (prior ? same(prior, current) : !current) {
      result.set(draft.id, draft);
    } else {
      const id = newId();
      if (current) comparison = [current.id, id];
      result.set(id, { ...draft, id, title: draft.title + ' (copy)' });
      if (draft.id === selected) selected = id;
      notice = 'This note changed in another tab. Your edits are in a separate copy.';
    }
  }
  return { merged: [...result.values()], selected, notice, comparison };
}

export const filterNotes = (notes: Note[], query: string) => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return notes;

  return notes.filter((note) => {
    const haystack = `${note.title}\n${note.content}`.toLowerCase();
    return haystack.includes(trimmed);
  });
};

export const getNoteStats = (content: string) => {
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = content.length;
  return { words, chars };
};
