import React, { useState } from 'react';
import s from './Toolkit.module.css';
import c from './ReviewTools.module.css';

const authResults = {
  aligned: 'Pass and aligned',
  unaligned: 'Pass without alignment',
  failed: 'Fail',
  absent: 'No result',
};
const policies = {
  none: 'Monitor',
  quarantine: 'Quarantine',
  reject: 'Reject',
};
type MailState = {
  spf: keyof typeof authResults;
  dkim: keyof typeof authResults;
  policy: keyof typeof policies;
};

function explain(key: 'spf' | 'dkim', value: MailState['spf']) {
  const identifier = key === 'spf' ? 'Envelope sender' : 'Signing domain';
  if (value === 'aligned') return identifier + ' matches the visible From domain under the sample alignment rules.';
  if (value === 'unaligned') return identifier + ' passed authentication but does not align with From.';
  if (value === 'absent') return 'No result is available for this check.';
  return 'Authentication failed for this check.';
}

export function MailAuth() {
  const [mail, setMail] = useState<MailState>({ spf: 'failed', dkim: 'aligned', policy: 'quarantine' });
  const pass = mail.spf === 'aligned' || mail.dkim === 'aligned';
  const result = pass ? 'At least one aligned check passed. Review the content separately.' :
    mail.policy === 'none' ? 'Neither check passed with alignment. The sender requests monitoring only.' :
      'Neither check passed with alignment. The sender requests ' +
        (mail.policy === 'reject' ? 'rejection.' : 'quarantine.');
  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <h2>Message checks</h2>
        {(['spf', 'dkim'] as const).map(key => (
          <label key={key}>{key.toUpperCase()} result
            <select aria-label={key.toUpperCase() + ' result'} value={mail[key]}
              onChange={e => setMail({ ...mail, [key]: e.target.value })}>
              {Object.entries(authResults).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
            </select>
          </label>
        ))}
        <label>DMARC failure policy
          <select aria-label="DMARC failure policy" value={mail.policy}
            onChange={e => setMail({ ...mail, policy: e.target.value as MailState['policy'] })}>
            {Object.entries(policies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </section>
      <section className={s.panel + ' ' + s.stack}>
        <div role="status">
          <h2 className={pass ? s.good : s.warn}>{pass ? 'DMARC pass' : 'DMARC fail'}</h2>
          <p>{result}</p>
        </div>
        <div className={s.note}><strong>SPF · Sending authorization</strong><p>{explain('spf', mail.spf)}</p></div>
        <div className={s.note}><strong>DKIM · Message signature</strong><p>{explain('dkim', mail.dkim)}</p></div>
        <p className={s.muted}>The receiving service makes the final delivery decision.</p>
      </section>
    </div>
  );
}

const roles = ['Reader', 'Contributor', 'Owner'];

function RoleSelect({ title, role, change }: { title: string; role: number; change: (role: number) => void }) {
  return (
    <label>{title}
      <select aria-label={title} value={role} onChange={e => change(Number(e.target.value))}>
        {roles.map((name, index) => <option value={index} key={name}>{name}</option>)}
      </select>
    </label>
  );
}

function Check({ label, value, change }: { label: string; value: boolean; change: (value: boolean) => void }) {
  return (
    <label className={s.check}>
      <input type="checkbox" checked={value} aria-label={label} onChange={e => change(e.target.checked)} />
      {label}
    </label>
  );
}

export function AccessPolicy() {
  const [minimum, setMinimum] = useState(1);
  const [role, setRole] = useState(1);
  const [requireMfa, setRequireMfa] = useState(true);
  const [requireDevice, setRequireDevice] = useState(true);
  const [mfa, setMfa] = useState(true);
  const [device, setDevice] = useState(false);
  const missing = [
    role < minimum && 'Role below ' + roles[minimum],
    requireMfa && !mfa && 'MFA incomplete',
    requireDevice && !device && 'Unmanaged device',
  ].filter(Boolean);
  return (
    <div className={s.stack}>
      <div className={s.columns}>
        <section className={s.panel + ' ' + s.stack}>
          <h2>Policy requirements</h2>
          <RoleSelect title="Minimum role" role={minimum} change={setMinimum} />
          <Check label="Require MFA" value={requireMfa} change={setRequireMfa} />
          <Check label="Require managed device" value={requireDevice} change={setRequireDevice} />
        </section>
        <section className={s.panel + ' ' + s.stack}>
          <h2>Sample sign-in</h2>
          <RoleSelect title="Assigned role" role={role} change={setRole} />
          <Check label="MFA completed" value={mfa} change={setMfa} />
          <Check label="Device managed" value={device} change={setDevice} />
        </section>
      </div>
      <div className={s.panel} role="status">
        <div className={s.toolbar}>
          <h2 className={missing.length ? s.warn : s.good}>{missing.length ? 'Deny access' : 'Allow access'}</h2>
          <span>{missing.length ? missing.join(' · ') : 'All active requirements are satisfied.'}</span>
        </div>
        <p className={s.muted}>Each required check must pass. In this example, Owner ranks above Contributor, then Reader.</p>
      </div>
    </div>
  );
}

const owners = ['Owner', 'Group', 'Others'];
const rights = ['Read', 'Write', 'Execute'];
const symbolicFor = (value: number) => Array.from('rwxrwxrwx', (char, index) =>
  value & (1 << (8 - index)) ? char : '-').join('');

function describeBits(bits: number, directory: boolean) {
  const actions = [];
  if (directory) {
    if (bits & 4) actions.push('List names');
    if (bits & 1) actions.push('Traverse');
    if (bits & 2) actions.push(bits & 1 ? 'Change entries' : 'Write needs traversal');
  } else {
    if (bits & 4) actions.push('Read contents');
    if (bits & 2) actions.push('Edit contents');
    if (bits & 1) actions.push('Execute');
  }
  return actions.join(' · ') || 'No permissions';
}

export function ModeInspector() {
  const [mode, setMode] = useState(0o640);
  const [directory, setDirectory] = useState(false);
  const [edit, setEdit] = useState<{ field: 'octal' | 'symbolic'; text: string } | null>(null);
  const symbolic = symbolicFor(mode);
  const octal = mode.toString(8).padStart(3, '0');
  function update(value: number) {
    setMode(value);
    setEdit(null);
  }
  function change(field: 'octal' | 'symbolic', text: string) {
    if (field === 'octal' && /^[0-7]{3}$/.test(text)) {
      update(parseInt(text, 8));
    } else if (field === 'symbolic' && /^(?:[r-][w-][x-]){3}$/.test(text)) {
      update(parseInt(text.replace(/-/g, '0').replace(/[rwx]/g, '1'), 2));
    } else {
      setEdit({ field, text });
    }
  }
  return (
    <div className={s.columns}>
      <section className={s.panel + ' ' + s.stack}>
        <div className={s.toolbar}>
          <h2>Permission bits</h2>
          <div role="group" aria-label="Object type" className={c.presets}>
            <button type="button" aria-pressed={!directory} onClick={() => setDirectory(false)}>File</button>
            <button type="button" aria-pressed={directory} onClick={() => setDirectory(true)}>Directory</button>
          </div>
        </div>
        <div className={c.bits} role="group" aria-label="Permission bits">
          <span aria-hidden="true" />
          {rights.map(name => <span key={name}>{directory && name === 'Execute' ? 'Traverse' : name}</span>)}
          {owners.map((who, i) => (
            <React.Fragment key={who}>
              <strong>{who}</strong>
              {rights.map((right, j) => {
                const mask = 1 << (8 - 3 * i - j);
                return (
                  <label key={right}>
                    <input type="checkbox" aria-label={who + ' ' + (directory && j === 2 ? 'traverse' : right.toLowerCase())}
                      checked={Boolean(mode & mask)} onChange={() => update(mode ^ mask)} />
                  </label>
                );
              })}
            </React.Fragment>
          ))}
        </div>
        <div className={c.presets} role="group" aria-label="Mode presets">
          {[0o600, 0o640, 0o644, 0o750].map(preset =>
            <button type="button" key={preset} aria-pressed={!edit && mode === preset}
              onClick={() => update(preset)}>{preset.toString(8)}</button>)}
        </div>
        <p className={s.muted}>{directory ?
          'Read lists names. Execute allows traversal. Adding or removing entries needs both write and traversal.' :
          'Read opens the contents, write permits changes and execute permits running a suitable file.'}</p>
      </section>
      <section className={s.panel + ' ' + s.stack}>
        <h2>Mode conversion</h2>
        <label>Octal mode
          <input aria-label="Octal mode" className={s.mono} type="text" inputMode="numeric" spellCheck={false}
            value={edit?.field === 'octal' ? edit.text : octal} aria-invalid={edit?.field === 'octal'}
            onChange={e => change('octal', e.target.value)} />
        </label>
        <label>Symbolic mode
          <input aria-label="Symbolic mode" className={s.mono} type="text" spellCheck={false}
            value={edit?.field === 'symbolic' ? edit.text : symbolic} aria-invalid={edit?.field === 'symbolic'}
            onChange={e => change('symbolic', e.target.value)} />
        </label>
        <p role="status" className={edit ? s.warn : s.note}>
          {edit ? (edit.field === 'octal' ? 'Use three digits from 0 to 7.' : 'Use three rwx groups with a dash for each unset bit.') +
            ' The grid shows the last valid mode.' :
            (directory ? 'Directory' : 'File') + ' · ' + octal + ' · ' + (directory ? 'd' : '-') + symbolic}
        </p>
        <dl className={c.rights}>
          {owners.map((who, i) => <div key={who}><dt>{who}</dt><dd>{describeBits((mode >> (6 - i * 3)) & 7, directory)}</dd></div>)}
        </dl>
        <p className={s.muted}>Each row adds read (4), write (2) and execute (1). This preview covers the nine basic bits only.</p>
      </section>
    </div>
  );
}
