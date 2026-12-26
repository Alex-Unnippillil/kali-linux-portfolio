import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RRule } from 'rrule';
import { parseRecurring } from '../../apps/todoist/utils/recurringParser';
import { previewTasksCsv, exportTasksCsv } from '../../apps/todoist/utils/tasksCsv';

const STORAGE_KEY = 'portfolio-tasks';

const initialGroups = {
  Today: [],
  Upcoming: [],
  Someday: [],
};

const WIP_LIMITS = {
  Today: 0,
  Upcoming: 0,
  Someday: 0,
};

const PRIORITY_COLORS = {
  high: 'bg-red-100 text-red-900',
  medium: 'bg-amber-100 text-amber-900',
  low: 'bg-emerald-100 text-emerald-900',
};

function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function newTaskId() {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + Math.random();
}

function parseGroups(text) {
  const value = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !Object.keys(value).some((key) => Object.hasOwn(initialGroups, key))) {
    throw new Error('Invalid task list');
  }
  for (const tasks of Object.values(value)) {
    if (!Array.isArray(tasks) || !tasks.every((task) =>
      task && (typeof task.id === 'number' || typeof task.id === 'string')
      && typeof task.title === 'string'
      && ['due', 'section', 'priority', 'recurring', 'rrule'].every((key) =>
        task[key] == null || typeof task[key] === 'string'))) {
      throw new Error('Invalid task data');
    }
    const seen = new Set();
    for (const task of tasks) {
      if (seen.has(String(task.id))) task.id = newTaskId();
      seen.add(String(task.id));
    }
  }
  return { ...initialGroups, ...value };
}

export default function Todoist() {
  const [groups, setGroups] = useState(initialGroups);
  const latestGroups = useRef(initialGroups);
  const pendingImport = useRef(null);
  const [animating, setAnimating] = useState('');
  const [form, setForm] = useState({
    title: '',
    due: '',
    priority: 'medium',
    section: '',
    recurring: '',
  });
  const schedule = useMemo(() => parseRecurring(
    form.recurring, new Date(form.due || localDay()),
  ), [form.due, form.recurring]);
  const recurringPreview = schedule?.preview ?? [];
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const storageBlocked = useRef(false);
  const [storageWarning, setStorageWarning] = useState('');
  const [quick, setQuick] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [view, setView] = useState('all');
  const [activeProject, setActiveProject] = useState('all');
  const [removed, setRemoved] = useState(null);
  const destination = activeProject === 'all' ? 'Today' : activeProject;
  const [editingTask, setEditingTask] = useState({ id: null, group: '', title: '' });
  const [calendarDate, setCalendarDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d;
  });
  const dragged = useRef({ group: '', id: null, title: '' });
  const liveRef = useRef(null);
  const animationTimer = useRef(null);
  const quickRef = useRef(null);
  const prefersReducedMotion = useRef(
    typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );

  useEffect(() => {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        latestGroups.current = parseGroups(data);
        setGroups(latestGroups.current);
      }
    } catch {
      storageBlocked.current = true;
      setStorageWarning('Could not read saved tasks. Changes are temporary. Export them before closing.');
    }
    return () => {
      clearTimeout(animationTimer.current);
      pendingImport.current?.abort();
    };
  }, []);

  const updateGroups = (newGroups) => {
    latestGroups.current = newGroups;
    setGroups(newGroups);
    if (storageBlocked.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newGroups));
      setStorageWarning('');
    } catch {
      setStorageWarning('Tasks could not be saved. Export your changes before closing.');
    }
  };

  const announce = (task, group) => {
    if (liveRef.current) liveRef.current.textContent = `Moved ${task} to ${group}`;
  };

  const finalizeMove = (newGroups, taskTitle, to) => {
    updateGroups(newGroups);
    announce(taskTitle, to);
    if (!prefersReducedMotion.current) {
      clearTimeout(animationTimer.current);
      setAnimating(to);
      animationTimer.current = setTimeout(() => setAnimating(''), 500);
    }
  };

  const handleDragStart = (group, task) => (e) => {
    dragged.current = { group, id: task.id, title: task.title };
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (group) => (e) => {
    e.preventDefault();
    const { group: from, id, title } = dragged.current;
    if (id == null || from === group) return;
    if (WIP_LIMITS[group] && groups[group].length >= WIP_LIMITS[group]) return;
    finalizeMove(moveTask(groups, from, group, id), title, group);
  };

  const handleDragOver = (e) => e.preventDefault();

  const moveTask = (data, from, to, id) => {
    const newGroups = {
      ...data,
      [from]: [...data[from]],
      [to]: [...data[to]],
    };
    const index = newGroups[from].findIndex((t) => t.id === id);
    if (index > -1) {
      const [task] = newGroups[from].splice(index, 1);
      const duplicate = newGroups[to].some(other => String(other.id) === String(task.id));
      newGroups[to].push(duplicate ? { ...task, id: newTaskId() } : task);
    }
    return newGroups;
  };

  const handleDayDrop = (date) => (e) => {
    e.preventDefault();
    const { group, id, title } = dragged.current;
    if (id == null) return;
    const newGroups = {
      ...groups,
      [group]: groups[group].map((t) =>
        t.id === id ? { ...t, due: date } : t,
      ),
    };
    updateGroups(newGroups);
    announce(title, date);
  };

  const saveEditing = () => {
    const { id, group, title } = editingTask;
    if (id == null) return;
    const newGroups = {
      ...groups,
      [group]: [...groups[group]],
    };
    const idx = newGroups[group].findIndex((t) => t.id === id);
    if (idx > -1 && title.trim()) {
      newGroups[group][idx] = { ...newGroups[group][idx], title: title.trim() };
      updateGroups(newGroups);
    }
    setEditingTask({ id: null, group: '', title: '' });
  };

  const handleKeyDown = (group, task) => (e) => {
    if (e.target !== e.currentTarget) return;
    const names = Object.keys(groups);
    const index = groups[group].findIndex((t) => t.id === task.id);
    if (e.key === ' ' || (e.ctrlKey && e.key.toLowerCase() === 'd')) {
      e.preventDefault();
      toggleCompleted(group, task.id);
      return;
    }
    if (e.key === 'ArrowUp' && index > 0) {
      e.preventDefault();
      const newGroups = { ...groups, [group]: [...groups[group]] };
      [newGroups[group][index - 1], newGroups[group][index]] = [
        newGroups[group][index],
        newGroups[group][index - 1],
      ];
      finalizeMove(newGroups, task.title, group);
    } else if (e.key === 'ArrowDown' && index < groups[group].length - 1) {
      e.preventDefault();
      const newGroups = { ...groups, [group]: [...groups[group]] };
      [newGroups[group][index + 1], newGroups[group][index]] = [
        newGroups[group][index],
        newGroups[group][index + 1],
      ];
      finalizeMove(newGroups, task.title, group);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      const colIndex = names.indexOf(group);
      const target = names[colIndex + dir];
      if (target && !(WIP_LIMITS[target] && groups[target].length >= WIP_LIMITS[target])) {
        finalizeMove(moveTask(groups, group, target, task.id), task.title, target);
      }
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  const getNextDue = (task) => {
    const baseDate = new Date(task.due || localDay());
    if (task.rrule) {
      try {
        // Older exports omit DTSTART. Anchor those schedules at the saved due day.
        const options = RRule.parseString(task.rrule);
        if (!options.dtstart) options.dtstart = baseDate;
        const rule = new RRule(options);
        const next = rule.after(baseDate);
        return next ? next.toISOString().split('T')[0] : task.due;
      } catch {
        return task.due;
      }
    }
    if (!task.recurring) return task.due;
    const phrase = task.recurring.toLowerCase();
    let nextDate;
    if (phrase.includes('week')) {
      nextDate = new Date(baseDate);
      nextDate.setDate(baseDate.getDate() + 7);
    } else if (phrase.includes('month')) {
      nextDate = new Date(baseDate);
      nextDate.setMonth(baseDate.getMonth() + 1);
    } else if (phrase.includes('year')) {
      nextDate = new Date(baseDate);
      nextDate.setFullYear(baseDate.getFullYear() + 1);
    } else {
      const days = [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ];
      const foundDay = days.findIndex((d) => phrase.includes(d));
      if (foundDay >= 0) {
        const currentDay = baseDate.getDay();
        let addDays = (foundDay - currentDay + 7) % 7;
        if (addDays === 0) addDays = 7;
        nextDate = new Date(baseDate);
        nextDate.setDate(baseDate.getDate() + addDays);
      }
    }
    if (!nextDate) return task.due;
    return nextDate.toISOString().split('T')[0];
  };

  const toggleCompleted = (group, id) => {
    const newGroups = {
      ...groups,
      [group]: groups[group].map((t) => {
        if (t.id !== id) return t;
        if (t.rrule || t.recurring) {
          return { ...t, due: getNextDue(t) };
        }
        return { ...t, completed: !t.completed };
      }),
    };
    updateGroups(newGroups);
  };

  const deleteTask = (group, task) => {
    const index = groups[group].findIndex(item => item.id === task.id);
    if (index < 0) return;
    setRemoved({ group, index, task });
    updateGroups({ ...groups, [group]: groups[group].filter(item => item.id !== task.id) });
  };

  const undoDelete = () => {
    if (!removed) return;
    const { group, index, task } = removed;
    const tasks = [...groups[group]];
    const duplicate = tasks.some(item => String(item.id) === String(task.id));
    tasks.splice(index, 0, duplicate ? { ...task, id: newTaskId() } : task);
    updateGroups({ ...groups, [group]: tasks });
    setRemoved(null);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    if (!form.title.trim() || (form.recurring.trim() && !schedule)) return;
    if (WIP_LIMITS[destination] && groups[destination].length >= WIP_LIMITS[destination]) return;
    const newTask = {
      id: newTaskId(),
      title: form.title.trim(),
      due: form.due || recurringPreview[0]?.toISOString().slice(0, 10),
      priority: form.priority,
      section: form.section || undefined,
      recurring: form.recurring.trim() || undefined,
      rrule: schedule?.rrule,
      completed: false,
    };
    const newGroups = {
      ...groups,
      [destination]: [...groups[destination], newTask],
    };
    finalizeMove(newGroups, form.title, destination);
    setForm({ title: '', due: '', priority: 'medium', section: '', recurring: '' });
  };

  const handleQuickAdd = (e) => {
    e.preventDefault();
    if (!quick.trim()) return;
    setError('');
    let due;
    let dateText = '';
    const inputLower = quick.toLowerCase();
    if (/\btomorrow\b/.test(inputLower)) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      due = localDay(d);
      dateText = 'tomorrow';
    } else if (/\btoday\b/.test(inputLower)) {
      const d = new Date();
      due = localDay(d);
      dateText = 'today';
    } else if (/next\s+(\w+)/.test(inputLower)) {
      const match = inputLower.match(/next\s+(\w+)/);
      if (match) {
        const word = match[1];
        if (['week', 'month', 'year'].includes(word)) {
          const d = new Date();
          if (word === 'week') d.setDate(d.getDate() + 7);
          if (word === 'month') d.setMonth(d.getMonth() + 1);
          if (word === 'year') d.setFullYear(d.getFullYear() + 1);
          due = localDay(d);
        } else {
          const dayIndex = [
            'sunday',
            'monday',
            'tuesday',
            'wednesday',
            'thursday',
            'friday',
            'saturday',
          ].findIndex((day) => day === word);
          if (dayIndex >= 0) {
            const todayIndex = new Date().getDay();
            let add = (dayIndex - todayIndex + 7) % 7;
            if (add === 0) add = 7;
            const d = new Date();
            d.setDate(d.getDate() + add);
            due = localDay(d);
          }
        }
        dateText = match[0];
      }
    } else {
      const dayMatch = inputLower.match(
        /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/
      );
      if (dayMatch) {
        const dayIndex = [
          'sunday',
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday',
        ].indexOf(dayMatch[1]);
        if (dayIndex >= 0) {
          const todayIndex = new Date().getDay();
          let add = (dayIndex - todayIndex + 7) % 7;
          if (add === 0) add = 7;
          const d = new Date();
          d.setDate(d.getDate() + add);
          due = localDay(d);
        }
        dateText = dayMatch[1];
      }
    }
    const priorityMatch = quick.match(/!([1-3])/);
    const sectionMatch = quick.match(/#(\w+)/);
    const recurringMatch = quick.match(/every\s+([a-z0-9\s]+)/i);
    const priorityMap = { '1': 'high', '2': 'medium', '3': 'low' };
    const priority = priorityMatch ? priorityMap[priorityMatch[1]] : 'medium';
    let title = quick.trim();
    if (dateText && !recurringMatch?.[0].toLowerCase().includes(dateText)) {
      title = title.replace(new RegExp(dateText, 'i'), '').trim();
    }
    if (priorityMatch) {
      title = title.replace(priorityMatch[0], '').trim();
    }
    if (sectionMatch) {
      title = title.replace(sectionMatch[0], '').trim();
    }
    if (recurringMatch) {
      title = title.replace(recurringMatch[0], '').trim();
    }
    const section = sectionMatch ? sectionMatch[1] : undefined;
    let recurring = recurringMatch ? recurringMatch[1].toLowerCase() : undefined;
    let rrule;
    if (recurringMatch) {
      const parsed = parseRecurring(
        recurringMatch[0],
        new Date(due || localDay()),
      );
      if (!parsed) {
        setError('Try a schedule like every Monday or every 2 weeks.');
        return;
      }
      setError('');
      rrule = parsed.rrule;
      if (!due && parsed?.preview[0]) {
        due = parsed.preview[0].toISOString().split('T')[0];
      }
    }
    const newTask = {
      id: newTaskId(),
      title: title || quick,
      due,
      priority,
      section,
      recurring,
      rrule,
      completed: false,
    };
    const newGroups = {
      ...groups,
      [destination]: [...groups[destination], newTask],
    };
    finalizeMove(newGroups, newTask.title, destination);
    setQuick('');
  };

  const handleExport = (csv) => {
    try {
      const body = csv ? exportTasksCsv(groups) : JSON.stringify(groups);
      const type = csv ? 'text/csv;charset=utf-8' : 'application/json';
      const url = URL.createObjectURL(new Blob([body], { type }));
      const a = document.createElement('a');
      a.href = url;
      a.download = csv ? 'tasks.csv' : 'tasks.json';
      try {
        a.click();
      } finally {
        URL.revokeObjectURL(url);
      }
      setError('');
    } catch {
      setError('Export failed. Check your browser download settings.');
    }
  };

  const applyImport = (imported) => {
    updateGroups(imported);
    setRemoved(null);
    setPreview(null);
    setEditingTask({ id: null, group: '', title: '' });
    setActiveProject('all');
    setView('all');
    setError('');
  };

  const handleImport = (e, csv) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    pendingImport.current?.abort();
    setPreview(null);
    if (file.size > 2097152) { setError('Choose a task file up to 2 MiB.'); return; }
    const reader = new FileReader();
    pendingImport.current = reader;
    reader.onload = () => {
      try {
        const current = latestGroups.current;
        if (csv) {
          setPreview({ ...previewTasksCsv(current, reader.result, localDay()), source: current });
          setError('');
          return;
        }
        const imported = parseGroups(reader.result);
        if (Object.values(current).some(tasks => tasks.length)
          && !window.confirm('Replace your current tasks with the imported list?')) return;
        applyImport(imported);
      } catch {
        setError(csv
          ? 'Invalid CSV. Check the header, quotes, dates and task values. Existing tasks are unchanged.'
          : 'Invalid task file. Existing tasks are unchanged.');
      }
    };
    reader.onerror = () => setError('Could not read the task file.');
    reader.onloadend = () => {
      if (pendingImport.current === reader) pendingImport.current = null;
    };
    reader.readAsText(file);
  };

  const matchesTask = (task) => {
    if (search && !task.title.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (statusFilter === 'completed' && !task.completed) return false;
    if (statusFilter === 'active' && task.completed) return false;
    if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
    return true;
  };

  const renderTask = (group, task) => {
    const isEditing = editingTask.group === group && editingTask.id === task.id;
    const today = localDay();
    const priority = task.priority === 'low' || task.priority === 'high' ? task.priority : 'medium';
    const priorityLabel = priority[0].toUpperCase() + priority.slice(1) + ' priority';
    let chipColor = 'bg-blue-100 text-blue-900';
    if (task.due) {
      if (task.due < today) chipColor = 'bg-red-100 text-red-900';
      else if (task.due === today) chipColor = 'bg-yellow-100 text-yellow-900';
    }
    return (
      <div key={JSON.stringify([group, task.id])} className="mb-1.5">
        <div
          tabIndex={0}
          draggable
          onDragStart={handleDragStart(group, task)}
          onDragEnd={() => { dragged.current = { group: '', id: null, title: '' }; }}
          onKeyDown={handleKeyDown(group, task)}
          className="rounded shadow bg-white text-black flex items-center px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
          role="listitem"
        >
          <label className="mr-2 inline-flex items-center">
            <input
              type="checkbox"
              aria-label="Toggle completion"
              checked={!!task.completed}
              onChange={() => toggleCompleted(group, task.id)}
              className="w-6 h-6 focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <div className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
            <div className="flex items-center">
              <span
                role="img"
                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md mr-2 text-xs font-bold ${PRIORITY_COLORS[priority]}`}
                aria-label={priorityLabel}
                title={priorityLabel}
              >
                {priorityLabel[0]}
              </span>
              <div className={`min-w-0 font-medium ${task.completed ? 'line-through text-slate-600' : ''}`}>{task.title}</div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs text-slate-600">
              {task.due && (
                <span className={`inline-flex items-center gap-1 px-2 py-[2px] rounded-full ${chipColor}`}>
                  <span aria-hidden>📅</span>
                  {task.due}
                </span>
              )}
              {task.section && <span>{task.section}</span>}
            </div>
          </div>
          <button
            onClick={() =>
              setEditingTask({ id: task.id, group, title: task.title })
            }
            className="ml-1 p-1 text-sm font-medium text-blue-800 hover:underline"
          >
            Edit
          </button>
          <button
            type="button"
            aria-label={`Delete ${task.title}`}
            title="Delete task"
            onClick={() => deleteTask(group, task)}
            className="rounded p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-800"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
            </svg>
          </button>
        </div>
        <div
          className={`transition-[max-height] duration-300 overflow-hidden px-2 ${isEditing ? 'max-h-20' : 'max-h-0'}`}
        >
          {isEditing && (
            <input
              aria-label="Edit task title"
              value={editingTask.title}
              onChange={(e) =>
                setEditingTask({ ...editingTask, title: e.target.value })
              }
              onBlur={saveEditing}
              onKeyDown={(e) => e.key === 'Enter' && saveEditing()}
              className="mt-1.5 w-full border p-1.5"
              autoFocus
            />
          )}
        </div>
      </div>
    );
  };

  const renderGroup = (name) => {
    const filtered = groups[name].filter(matchesTask);
    const bySection = Object.create(null);
    filtered.forEach((t) => {
      const sec = t.section || 'General';
      if (!bySection[sec]) bySection[sec] = [];
      bySection[sec].push(t);
    });
    const groupClass = `flex-1 min-w-[min(100%,13.25rem)] px-2 py-1.5 border-r last:border-r-0 border-gray-300 overflow-y-auto ${
      !prefersReducedMotion.current ? 'transition-colors' : ''
    } ${animating === name ? 'bg-blue-200' : ''}`;
    return (
      <div
        key={name}
        onDragOver={handleDragOver}
        onDrop={handleDrop(name)}
        className={groupClass}
      >
        <h2 className="mb-1.5 font-bold text-lg text-gray-800">
          {name}
          {WIP_LIMITS[name] ? ` (${groups[name].length}/${WIP_LIMITS[name]})` : ''}
        </h2>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center text-slate-600 mt-3">
            <img src="/empty-tasks.svg" alt="" className="w-16 h-16 mb-1.5" />
            <span className="text-sm">{groups[name].length ? 'No matching tasks' : 'No tasks'}</span>
          </div>
        ) : (
          Object.keys(bySection).map((sec) => (
            <div key={sec} className="mb-4">
              {sec !== 'General' && <h3 className="font-semibold">{sec}</h3>}
              <div role="list" aria-label={sec === 'General' ? name : `${name} – ${sec}`}>
                {bySection[sec].map((task) => renderTask(name, task))}
              </div>
            </div>
          ))
        )}
      </div>
    );
  };

  const todayStr = localDay();
  const flatTasks = Object.entries(groups)
    .filter(([name]) => activeProject === 'all' || name === activeProject)
    .flatMap(([group, tasks]) => tasks.map(task => ({ ...task, group })));
  const todayTasks = flatTasks.filter((t) => t.due === todayStr && matchesTask(t));
  const upcomingTasks = flatTasks
    .filter((t) => t.due && t.due > todayStr && matchesTask(t))
    .sort((a, b) => a.due.localeCompare(b.due));

  const projectNames = Object.keys(groups);
  const completedCount = flatTasks.filter(task => task.completed).length;
  const filtersActive = search || statusFilter !== 'all' || priorityFilter !== 'all';

  const renderCalendar = () => {
    const start = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
    const end = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0);
    const tasksByDate = Object.create(null);
    flatTasks
      .filter((t) => t.due && matchesTask(t))
      .forEach((t) => {
        (tasksByDate[t.due] ||= []).push(t);
      });
    const days = [];
    for (let i = 0; i < start.getDay(); i++) days.push(null);
    for (let d = 1; d <= end.getDate(); d++) {
      const dateStr = localDay(new Date(calendarDate.getFullYear(), calendarDate.getMonth(), d));
      days.push({ dateStr, tasks: tasksByDate[dateStr] || [] });
    }
    while (days.length % 7 !== 0) days.push(null);
    const monthLabel = start.toLocaleString('default', { month: 'long', year: 'numeric' });
    return (
      <div className="min-w-0 flex-1 p-2 overflow-auto">
        <div className="flex items-center justify-between mb-2">
          <button
            onClick={() => {
              setCalendarDate(
                new Date(
                  calendarDate.getFullYear(),
                  calendarDate.getMonth() - 1,
                  1,
                ),
              );
            }}
            aria-label="Previous month"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-blue-900 hover:bg-sky-100"
          >
            &lt;
          </button>
          <h2 className="font-bold text-lg">{monthLabel}</h2>
          <button
            onClick={() => {
              setCalendarDate(
                new Date(
                  calendarDate.getFullYear(),
                  calendarDate.getMonth() + 1,
                  1,
                ),
              );
            }}
            aria-label="Next month"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-blue-900 hover:bg-sky-100"
          >
            &gt;
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-sm">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="text-center font-semibold">
              {d}
            </div>
          ))}
          {days.map((day, idx) => (
            <div
              key={idx}
              className={`min-w-0 rounded border min-h-[68px] p-1 ${day?.dateStr === todayStr ? 'border-sky-600 bg-sky-100' : 'border-slate-300 bg-white'}`}
              onDragOver={handleDragOver}
              onDrop={day ? handleDayDrop(day.dateStr) : undefined}
            >
              {day && (
                <React.Fragment>
                  <div className="text-xs">
                    {parseInt(day.dateStr.split('-')[2], 10)}
                  </div>
                  {day.tasks.map((t) => (
                    <div
                      key={JSON.stringify([t.group, t.id])}
                      draggable
                      onDragStart={handleDragStart(t.group, t)}
                      onDragEnd={() => { dragged.current = { group: '', id: null, title: '' }; }}
                      className="mt-1 p-1 bg-sky-100 text-sky-950 rounded text-xs [overflow-wrap:anywhere]"
                    >
                      {t.title}
                    </div>
                  ))}
                </React.Fragment>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-auto bg-slate-100 text-slate-900 [&_input]:bg-white [&_select]:bg-white [&_input]:text-slate-900 [&_select]:text-slate-900 [&_input]:rounded [&_select]:rounded [&_input]:min-w-0 [&_input]:max-w-full [&_input]:placeholder:text-slate-700 [&_input]:border-slate-500 [&_select]:border-slate-500 [&_button:focus-visible]:outline [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-blue-600"
      role="region"
      aria-label="Tasks"
      onKeyDown={(event) => {
        if (event.key.toLowerCase() === 'q' && !event.altKey && !event.metaKey && !event.ctrlKey
          && !event.target.closest('input, textarea, select, [contenteditable]')) {
          event.preventDefault();
          quickRef.current?.focus();
        }
      }}
    >
      <div role="group" aria-label="Projects" className="flex gap-1 flex-wrap border-b border-slate-700 p-2 bg-slate-900">
        <button
          aria-pressed={activeProject === 'all'}
          onClick={() => setActiveProject('all')}
          className={`text-left px-2 py-1 rounded-full transition-colors ${
            activeProject === 'all'
              ? 'bg-sky-700 text-white'
              : 'text-slate-100 hover:bg-slate-700'
          }`}
        >
          All Projects
        </button>
        {projectNames.map((name) => (
          <button
            key={name}
            aria-pressed={activeProject === name}
            onClick={() => setActiveProject(name)}
            className={`text-left px-2 py-1 rounded-full transition-colors ${
              activeProject === name
                ? 'bg-sky-700 text-white'
                : 'text-slate-100 hover:bg-slate-700'
            }`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div aria-live="polite" className="sr-only" ref={liveRef} />
        {storageWarning && <p role="alert" className="bg-amber-100 p-2">{storageWarning}</p>}
        {preview && <section aria-label="CSV import preview" className="p-3 mx-2 rounded border border-blue-200 bg-blue-50 text-slate-900 text-sm">
          <strong>Review CSV import</strong>
          <p role="status">{preview.added} new · {preview.duplicates.length} duplicates · {preview.invalid.length} invalid</p>
          {preview.invalid.length>0 && <p>Check data rows {preview.invalid.slice(0,10).join(', ')} for dates, priorities and missing fields.</p>}
          {preview.source!==groups && <p>Tasks changed. Select the CSV again for a fresh preview.</p>}
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" className="px-2 py-1 rounded bg-blue-700 text-white disabled:opacity-50"
              disabled={!preview.added || groups!==preview.source} onClick={()=>{
                if (latestGroups.current===preview.source) applyImport(preview.groups);
              }}>Import new tasks</button>
            <button type="button" className="px-2" onClick={()=>setPreview(null)}>Cancel import</button>
          </div>
        </section>}
        {error && <p role="alert" className="bg-red-100 p-2">{error}</p>}
        <div className="border-b border-slate-300 bg-white p-3 flex flex-col gap-2">
          <div className="flex items-center gap-3 text-sm">
            <strong className="shrink-0 text-slate-800">{completedCount} of {flatTasks.length} complete</strong>
            <progress aria-label="Project progress" className="h-2 min-w-0 flex-1 accent-sky-700" max={Math.max(1, flatTasks.length)} value={completedCount} />
            {filtersActive && (
              <button className="shrink-0 text-blue-800 underline" onClick={() => { setSearch(''); setStatusFilter('all'); setPriorityFilter('all'); }}>
                Clear filters
              </button>
            )}
          </div>
          <form onSubmit={handleQuickAdd} className="flex gap-2">
            <input
              aria-label="Quick add"
              ref={quickRef}
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
              placeholder="Quick add (e.g., 'Pay bills tomorrow !1')"
              className="border p-2 flex-1"
            />
            <button
              type="submit"
              className="px-2 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Add
            </button>
          </form>
          <form onSubmit={handleAdd} aria-label="Task details" className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-slate-100 p-2">
            <input
              aria-label="Task title"
              name="title"
              value={form.title}
              onChange={handleChange}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd(e)}
              placeholder="Task"
              className="min-w-0 flex-auto border p-1.5"
              required
            />
            <input
              type="date"
              aria-label="Due date"
              name="due"
              value={form.due}
              onChange={handleChange}
              className="min-w-0 flex-auto border p-1.5"
            />
            <input
              aria-label="Section"
              name="section"
              value={form.section}
              onChange={handleChange}
              placeholder="Section"
              className="min-w-0 flex-auto border p-1.5"
            />
            <input
              aria-label="Recurring schedule"
              name="recurring"
              value={form.recurring}
              onChange={handleChange}
              placeholder="Recurring (e.g., every mon)"
              className="min-w-0 flex-auto border p-1.5"
            />
            {form.recurring.trim() && !schedule && (
              <p role="alert">Try a schedule like every Monday or every 2 weeks.</p>
            )}
            {recurringPreview.length > 0 && (
              <div className="text-xs text-slate-600">
                Next: {recurringPreview
                  .map((d) => d.toISOString().split('T')[0])
                  .join(', ')}
              </div>
            )}
            <select
              aria-label="Priority"
              name="priority"
              value={form.priority}
              onChange={handleChange}
              className="min-w-0 flex-auto border p-1.5"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <button
              type="submit"
              className="px-2 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Search tasks"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="flex-[1_1_6rem] border p-1.5"
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-w-0 border p-1.5"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="min-w-0 border p-1.5"
            >
              <option value="all">All priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div role="group" aria-label="Task view" className="flex flex-wrap gap-1">
              {Object.entries({ all: 'Board', today: 'Due today', upcoming: 'Due later', calendar: 'Calendar' }).map(([id, title]) => (
                <button
                  key={id}
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                  className="rounded border border-slate-500 bg-white px-2 py-1 text-sm font-medium text-slate-800 hover:bg-sky-100 aria-pressed:border-sky-800 aria-pressed:bg-sky-800 aria-pressed:text-white"
                >
                  {title}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Transfer tasks" className="flex flex-wrap gap-1 text-sm font-medium text-blue-900">
              <button className="rounded px-2 py-1 hover:bg-blue-100" onClick={() => handleExport(false)}>Export</button>
              <button className="rounded px-2 py-1 hover:bg-blue-100" onClick={() => handleExport(true)}>Export CSV</button>
              <label className="cursor-pointer rounded px-2 py-1 hover:bg-blue-100 focus-within:ring-2 focus-within:ring-blue-600">
                Import
                <input aria-label="Import JSON" type="file" accept="application/json" onChange={(event) => handleImport(event, false)} className="sr-only" />
              </label>
              <label className="cursor-pointer rounded px-2 py-1 hover:bg-blue-100 focus-within:ring-2 focus-within:ring-blue-600">
                Import CSV
                <input aria-label="Import CSV" type="file" accept="text/csv" onChange={(event) => handleImport(event, true)} className="sr-only" />
              </label>
            </div>
          </div>
        </div>
        {removed && (
          <div role="status" className="flex items-center justify-between gap-2 bg-slate-800 px-3 py-1 text-sm text-white">
            <span className="truncate">Deleted {removed.task.title}</span>
            <button className="shrink-0 p-1 font-semibold text-sky-200 underline" onClick={undoDelete}>Undo delete</button>
          </div>
        )}
        <div className="flex flex-1 flex-wrap">
          {view === 'all'
            ? (activeProject === 'all'
                ? projectNames.map((name) => renderGroup(name))
                : renderGroup(activeProject))
            : view === 'calendar'
              ? renderCalendar()
              : (
                <div
                  className="flex-1 p-2 overflow-y-auto"
                >
                  <h2 className="mb-2 font-bold text-lg text-gray-800">
                    {view === 'today' ? 'Today' : 'Upcoming'}
                  </h2>
                  {(view === 'today' ? todayTasks : upcomingTasks).length === 0 && (
                    <p className="text-slate-600">No matching tasks for this date range.</p>
                  )}
                  <div role="list" aria-label={view === 'today' ? 'Today' : 'Upcoming'}>
                    {(view === 'today' ? todayTasks : upcomingTasks).map((task) =>
                      renderTask(task.group, task)
                    )}
                  </div>
                </div>
              )}
        </div>
      </div>
    </div>
  );
}

export const displayTodoist = () => {
  return <Todoist />;
};
