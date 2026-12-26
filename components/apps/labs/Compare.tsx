import React, { useState } from 'react';
import s from './Lab.module.css';

const assetSample = ['Atlas-01\nAtlas-02\nBirch-01\nCedar-01', 'Atlas-02\nBirch-01\nCedar-01\nDelta-03\nDelta-04'];
const zones = ['Studio', 'Finance', 'Guest', 'Support'];
const destinations = ['Print', 'Billing', 'Help desk'];
const approved = ['Studio → Print', 'Studio → Help desk', 'Finance → Billing', 'Finance → Help desk', 'Support → Help desk'];

function Changes({ initial, proposed, policy }: { initial: string[]; proposed: string[]; policy?: boolean }) {
  const before = new Set(initial);
  const after = new Set(proposed);
  const added = [...after].filter(name => !before.has(name));
  const removed = [...before].filter(name => !after.has(name));
  const kept = [...before].filter(name => after.has(name));
  return (
    <div className={s.panel} data-result="true">
      <h2>{policy ? 'Permission changes' : 'Asset changes'}</h2>
      <p className={s.explanation} role="status">
        {added.length} added · {removed.length} removed · {kept.length} unchanged
      </p>
      {([[policy ? 'New permissions' : 'New assets', added], [policy ? 'Revoked' : 'Missing', removed], ['Unchanged', kept]] as const)
        .map(([title, items], i) => (
          <details key={title} open={i !== 2} className={s.diff}>
            <summary>{title} ({items.length})</summary>
            {items.length === 0 ? 'None' : <ul>{items.map(value => <li key={value}>{value}
              {policy && i!==2 && <p className={s.caption}>{i===0
                ? 'This group would gain access outside the approved policy. Confirm a business need or remove this grant.'
                : 'This group would lose an approved service. Restore the grant or record the change in policy.'}</p>}
            </li>)}</ul>}
          </details>
        ))}
    </div>
  );
}

export function InventoryDiff() {
  const [lists, setLists] = useState(assetSample);
  const [ignoreCase, setIgnoreCase] = useState(true);
  const duplicates = lists.map(list => {
    const occurrences = new Map<string, number[]>();
    list.split('\n').forEach((line, i) => {
      const key = ignoreCase ? line.trim().toUpperCase() : line.trim();
      if (!key) return;
      if (!occurrences.has(key)) occurrences.set(key, []);
      occurrences.get(key)!.push(i + 1);
    });
    return [...occurrences].filter(([,lines])=>lines.length>1);
  });
  const normalize = (value: string) => value.split('\n').map(line => line.trim())
    .filter(Boolean).map(label => ignoreCase ? label.toUpperCase() : label);
  return (
    <div className={s.columns}>
      <div className={s.panel}>
        <div className={s.toolbar}>
          <h2>Asset lists</h2>
          <div className={s.choices}>
            <button type="button" onClick={() => setLists([lists[1], lists[0]])}>Swap</button>
            <button type="button" onClick={() => setLists(['', ''])}>Clear</button>
          </div>
        </div>
        <p className={s.caption}>One ID per line. Duplicates count once. Blank lines are skipped. Lists stay in this window.</p>
        <div className={s.fields}>
          {['Previous', 'Current'].map((name, i) => (
            <label key={name}>{name}
              <textarea aria-label={name} rows={6} value={lists[i]} spellCheck={false} maxLength={12000}
                onChange={e => setLists(lists.map((v, j) => j === i ? e.target.value : v))} />
            </label>
          ))}
        </div>
        <label className={s.check}><input type="checkbox" aria-label="Ignore case" checked={ignoreCase}
          onChange={e => setIgnoreCase(e.target.checked)} />Ignore case</label>
        {duplicates.map((items,i)=>items.length>0 && <details key={i} open className={s.diff}>
          <summary>{i?'Current':'Previous'} · {items.reduce((n,[,lines])=>n+lines.length-1,0)} duplicate rows</summary>
          {items.map(([key,lines])=><p key={key}>{key} · lines {lines.join(', ')}</p>)}
        </details>)}
      </div>
      <Changes initial={normalize(lists[0])} proposed={normalize(lists[1])} />
    </div>
  );
}

export function ZoneReview() {
  const [policy, setPolicy] = useState([...approved.slice(1), 'Guest → Billing']);
  return (
    <div className={s.columns}>
      <div className={s.panel}>
        <h2>Proposed permissions</h2>
        <p className={s.caption}>Check a box to allow a group to use a sample service. Compare the proposal with the approved permissions.</p>
        <table className={s.matrix} aria-label="Sample zone permissions">
          <thead><tr><th scope="col">Zone</th>{destinations.map(d => <th key={d} scope="col">{d}</th>)}</tr></thead>
          <tbody>{zones.map(zone => <tr key={zone}><th scope="row">{zone}</th>
            {destinations.map(d => {
              const id = zone + ' → ' + d;
              return <td key={id}><label>
                <input type="checkbox" aria-label={id} checked={policy.includes(id)}
                  onChange={e => setPolicy(e.target.checked ? [...policy, id] : policy.filter(p => p !== id))} />
              </label></td>;
            })}</tr>)}</tbody>
        </table>
        <button type="button" onClick={() => setPolicy(approved)}>Use approved permissions</button>
      </div>
      <Changes initial={approved} proposed={policy} policy />
    </div>
  );
}
