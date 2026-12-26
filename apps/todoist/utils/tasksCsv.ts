import { parseRecurring } from './recurringParser';

type Task = {
  id: string | number;
  title: string;
  due?: string;
  priority?: string;
  section?: string;
  recurring?: string;
  completed?: boolean;
  rrule?: string;
};
type Groups = Record<string, Task[]>;

const columns = ['title', 'due', 'priority', 'section', 'recurring', 'group', 'completed'];

export function exportTasksCsv(groups: Groups) {
  const rows = Object.entries(groups).flatMap(([group, tasks]) =>
    tasks.map(task => [
      task.title, task.due ?? '', task.priority || 'medium', task.section ?? '',
      task.recurring ?? '', group, String(!!task.completed),
    ]),
  );
  return [columns, ...rows].map(row =>
    row.map(field => '"' + field.replace(/"/g, '""') + '"').join(','),
  ).join('\r\n');
}

// Quoted cells can contain both line breaks and escaped double quotes.
// Reject malformed rows before committing any part of an import.
function parseRows(raw: string) {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let state: 'plain' | 'quoted' | 'closed' = 'plain';
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i];
    if (state === 'quoted') {
      if (ch === undefined) throw new Error('Unclosed quote');
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += ch; i++; }
      else state = 'closed';
    } else if (ch === ',' || ch === '\n' || ch === '\r' || ch === undefined) {
      row.push(state === 'closed' ? field : field.trim());
      if (ch !== ',') {
        if (row.length > 1 || row[0] || state === 'closed') rows.push(row);
        row = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
      state = 'plain';
      field = '';
    } else if (state === 'closed') {
      if (!/\s/.test(ch)) throw new Error('Unexpected text after quote');
    } else if (ch === '"') {
      if (field.trim()) throw new Error('Unexpected quote');
      field = '';
      state = 'quoted';
    } else {
      field += ch;
    }
  }
  return rows;
}

export function appendTasksCsv(groups: Groups, text: string, today: string): Groups {
  return prepareTasks(groups, text, today, false).groups;
}

export function previewTasksCsv(groups: Groups, text: string, today: string) {
  return prepareTasks(groups, text, today, true);
}

function identity(group: string, task: Task) {
  return JSON.stringify([group, task.title.trim(), task.due || '', task.priority || 'medium',
    task.section || '', task.recurring || '', Boolean(task.completed)]);
}

function prepareTasks(groups: Groups, text: string, today: string, preview: boolean) {
  const [header, ...rows] = parseRows(text);
  if (!header || !rows.length) throw new Error('Missing rows');
  const keys = header.map(cell => cell.trim().toLowerCase());
  if (!keys.includes('title') || new Set(keys).size !== keys.length) throw new Error('Invalid header');
  const result = new Map(Object.entries(groups).map(([name, tasks]) => [name, [...tasks]]));
  const batch = globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random();
  const invalid: number[] = [], duplicates: number[] = [];
  const seen = new Set([...result].flatMap(([group, tasks]) => tasks.map(task => identity(group, task))));
  const append = (row: string[], index: number) => {
    if (row.length !== header.length) throw new Error('Incomplete row');
    const get = (key: string) => row[keys.indexOf(key)] ?? '';
    const title = get('title');
    const group = get('group') || 'Today';
    const completed = get('completed').trim().toLowerCase() || 'false';
    const priority = get('priority').trim().toLowerCase() || 'medium';
    let due = get('due').trim();
    if (!title.trim() || !group.trim() || !['true', 'false', '1', '0'].includes(completed)
        || !['low', 'medium', 'high'].includes(priority)) throw new Error('Invalid task');
    if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due)
        || new Date(due).toISOString().slice(0, 10) !== due)) throw new Error('Invalid date');
    const recurring = get('recurring').trim();
    let rrule;
    if (recurring) {
      const phrase = /^every\s/i.test(recurring) ? recurring : 'every ' + recurring;
      const schedule = parseRecurring(phrase, new Date(due || today));
      if (!schedule) throw new Error('Invalid schedule');
      rrule = schedule.rrule;
      if (!due && schedule.preview[0]) due = schedule.preview[0].toISOString().slice(0, 10);
    }
    const tasks = result.get(group) ?? [];
    const task: Task = {
      id: batch + '-' + index, title, priority, due: due || undefined,
      section: get('section') || undefined, recurring: recurring || undefined,
      completed: completed === 'true' || completed === '1', rrule,
    };
    const key = identity(group,task);
    if (preview && seen.has(key)) { duplicates.push(index + 1); return; }
    seen.add(key);
    tasks.push(task);
    result.set(group, tasks);
  };
  rows.forEach((row,index)=>{
    try { append(row,index); } catch(error) {
      if (!preview) throw error;
      invalid.push(index+1);
    }
  });
  return { groups:Object.fromEntries(result), invalid, duplicates, added:rows.length-invalid.length-duplicates.length };
}
