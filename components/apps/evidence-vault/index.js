import React, { useRef, useState, useEffect, useMemo } from 'react';

import lab from '../Simulation.module.css';

// Build hierarchical tree from slash-delimited tags
const buildTagTree = (items) => {
  const root = Object.create(null);
  items.forEach((item) => {
    item.tags.forEach((tag) => {
      const parts = tag.split('/').filter(Boolean);
      let node = root;
      parts.forEach((part, idx) => {
        node[part] = node[part] || { children: Object.create(null), items: [] };
        if (idx === parts.length - 1) {
          node[part].path = parts.join(' / ');
          node[part].items.push(item);
        }
        node = node[part].children;
      });
    });
  });
  return root;
};

const TagTree = ({ data, onSelect, selected }) => (
  <ul className="pl-4">
    {Object.entries(data).map(([name, node]) => (
      <TagTreeNode key={name} name={name} node={node} onSelect={onSelect} selected={selected} />
    ))}
  </ul>
);

const TagTreeNode = ({ name, node, onSelect, selected }) => {
  const hasChildren = Object.keys(node.children).length > 0;
  return (
    <li className="mb-1">
      {hasChildren ? (
        <details>
          <summary className="cursor-pointer">{name}</summary>
          {node.items.length > 0 && (
            <button
              aria-pressed={selected === node}
              onClick={() => onSelect(node)}
              className="ml-2 text-xs text-blue-400 hover:underline"
            >
              View items
            </button>
          )}
          <TagTree data={node.children} onSelect={onSelect} selected={selected} />
        </details>
      ) : (
        <button
          aria-pressed={selected === node}
          onClick={() => onSelect(node)}
          className="text-left hover:underline"
        >
          {name}
        </button>
      )}
    </li>
  );
};

const normalizeTags = (value) => [...new Set(value.split(',')
  .map(tag => tag.split('/').map(part => part.trim()).filter(Boolean).join('/'))
  .filter(Boolean))];

const EvidenceVaultApp = () => {
  const [items, setItems] = useState([]);
  const [selectedNode, setSelectedNode] = useState(null);
  const [draft, setDraft] = useState(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);
  const noteButton = useRef(null);
  const fileButton = useRef(null);
  const firstField = useRef(null);
  const returnFocus = useRef(null);
  const counter = useRef(0);
  const downloads = useRef(new Set());
  const treeData = useMemo(() => buildTagTree(items), [items]);
  const displayItems = selectedNode ? selectedNode.items : items;

  useEffect(() => {
    const urls = downloads.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (draft) firstField.current?.focus();
    else returnFocus.current?.focus();
  }, [draft]);

  const closeDraft = () => {
    setTitle('');
    setError('');
    setDraft(null);
    returnFocus.current = (draft.file ? fileButton : noteButton).current;
  };

  const save = (event) => {
    event.preventDefault();
    if (!draft.file && !title.trim()) return;
    const fields = new FormData(event.currentTarget);
    const tags = normalizeTags(fields.get('tags'));
    const item = { id: ++counter.current, tags };
    if (draft.file) {
      try {
        item.url = URL.createObjectURL(draft.file);
        downloads.current.add(item.url);
      } catch {
        setError('Could not prepare this file for download. Try again or cancel.');
        return;
      }
      item.type = 'file';
      item.name = draft.file.name;
    } else {
      item.type = 'note';
      item.title = title.trim();
      item.content = fields.get('content');
    }
    setItems(previous => [item, ...previous]);
    setSelectedNode(null);
    closeDraft();
  };

  return (
    <div className={`${lab.lab} ${lab.page}`}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={lab.caption}>This window only</p>
          <h2 className={lab.title}>Evidence Vault</h2>
        </div>
        <div className={draft ? 'hidden' : 'flex flex-wrap gap-2'}>
          <button ref={noteButton} onClick={() => setDraft({})} className={lab.action}>Add Note</button>
          <button ref={fileButton} onClick={() => fileInputRef.current?.click()} className={lab.secondary}>Add File</button>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Select file"
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) setDraft({ file });
              event.target.value = '';
            }}
          />
        </div>
      </header>
      <p className={lab.copy}>Notes and files stay here until you close this window.</p>
      <div className={lab.vault}>
        <nav aria-label="Filter by tag">
          <button onClick={() => setSelectedNode(null)} aria-pressed={!selectedNode}>All Items</button>
          <TagTree data={treeData} onSelect={setSelectedNode} selected={selectedNode} />
        </nav>
        <div className="min-w-0 space-y-3">
          {draft && (
            <form onSubmit={save} className={`${lab.panel} space-y-3`}>
              {draft.file ? <h3 className={lab.title}>{draft.file.name}</h3> : (
                <>
                  <label>Note title
                    <input aria-label="Note title" ref={firstField} required className={lab.field} value={title} onChange={e => setTitle(e.target.value)} />
                  </label>
                  <label>Note content
                    <textarea aria-label="Note content" name="content" rows={4} className={lab.field} />
                  </label>
                </>
              )}
              <label>Tags
                <input aria-label="Tags" name="tags" className={lab.field} ref={draft.file ? firstField : null} placeholder="Project/Reviews, Notes" />
              </label>
              <p className={lab.copy}>Separate tags with commas. Use / for nested tags.</p>
              {error && <p role="alert">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={!draft.file && !title.trim()} className={lab.action}>
                  {draft.file ? 'Save file' : 'Save note'}
                </button>
                <button type="button" onClick={closeDraft} className={lab.secondary}>Cancel</button>
              </div>
            </form>
          )}
          {!draft && items.length === 0 && (
            <div className={lab.panel}>
              <h3 className={lab.title}>Start a collection</h3>
              <p className={lab.copy}>Add a note or choose a file. Use tags to group related items and find them here.</p>
            </div>
          )}
          <p role="status" className="mb-3 break-words text-sm text-cyan-100">
            {selectedNode?.path || 'All Items'} · {displayItems.length} {displayItems.length === 1 ? 'item' : 'items'}
          </p>
          <ul className="space-y-3">
            {displayItems.map(item => (
              <li key={item.id} className={lab.panel}>
                <h3 className="font-semibold">{item.title || item.name}</h3>
                {item.type === 'note' ? (
                  <p className="mt-2 whitespace-pre-wrap text-sm">{item.content}</p>
                ) : (
                  <a href={item.url} download={item.name} className="text-sm text-cyan-300 underline">Download</a>
                )}
                {item.tags.length > 0 && <p className="mt-2 text-sm text-slate-300">Tags: {item.tags.join(', ')}</p>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default EvidenceVaultApp;
