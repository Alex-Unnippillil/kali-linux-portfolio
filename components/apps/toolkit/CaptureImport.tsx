import React, { useState } from 'react';
import s from './Toolkit.module.css';

export type Frame = [minute: number, protocol: string, bytes: number];

function fields(line: string) {
  const parts: string[] = [];
  let quoted = false;
  let closed = false;
  let part = '';
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') {
        part += '"';
        i++;
      } else if (quoted) {
        quoted = false;
        closed = true;
      } else {
        if (closed || part.trim()) throw Error('Unexpected quote inside a CSV field.');
        quoted = true;
      }
    } else if (!quoted && line[i] === ',') {
      parts.push(part.trim());
      part = '';
      closed = false;
    } else if (closed && line[i].trim()) throw Error('Unexpected text after a quoted CSV field.');
    else part += line[i];
  }
  if (quoted) throw Error('Use one packet per CSV line with closed quotation marks.');
  parts.push(part.trim());
  return parts;
}

/** Retain only aggregate inputs. Never use addresses, descriptions or packet contents. */
export function parseSummary(csv: string): Frame[] {
  if (csv.length > 1048576) throw Error('Choose a CSV up to 1 MiB.');
  const rows = csv.trim().split(/\r\n?|\n/, 20002);
  if (rows.length > 20001) throw Error('Use a summary with up to 20,000 packets.');
  const header = fields(rows.shift() ?? '').map((s) => s.toLowerCase());
  const protocol = header.indexOf('protocol');
  const length = header.indexOf('length');
  if (protocol < 0 || length < 0)
    throw Error('Include Protocol and Length columns in a comma-separated CSV.');
  if (header.lastIndexOf('length') !== length || header.lastIndexOf('protocol') !== protocol)
    throw Error('Include just one Protocol and one Length column.');
  const seen = new Set<string>();
  const result: Frame[] = [];
  rows.forEach((line, index) => {
    if (!line.trim()) return;
    const row = fields(line);
    const name = row[protocol];
    if (
      row.length !== header.length ||
      !/^[A-Za-z0-9][A-Za-z0-9_.+ ()/:,-]{0,39}$/.test(name || '') ||
      !/^\d{1,8}$/.test(row[length]) ||
      Number(row[length]) < 1
    )
      throw Error('Check the protocol and packet length on line ' + (index + 2) + '.');
    seen.add(name);
    if (seen.size > 256) throw Error('Use up to 256 different protocols.');
    result.push([0, name, Number(row[length])]);
  });
  if (!result.length) throw Error('Add at least one row after the header.');
  return result;
}

export default function CaptureImport({
  active,
  onLoad,
}: {
  active: boolean;
  onLoad: (data: Frame[] | null) => void;
}) {
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  async function load(file: File) {
    setReading(true);
    setError('');
    try {
      if (file.size > 1048576) throw Error('Choose a CSV up to 1 MiB.');
      const text = await file.text().catch(() => {
        throw Error('Could not read the CSV.');
      });
      onLoad(parseSummary(text));
    } catch (reason) {
      setError((reason as Error).message + ' Previous results are unchanged.');
    } finally {
      setReading(false);
    }
  }
  return (
    <div className={s.stack}>
      <div className={s.toolbar}>
        <span className={s.badge}>{active ? 'Local CSV' : 'Sample data'}</span>
        {active && (
          <button
            type="button"
            disabled={reading}
            onClick={() => {
              onLoad(null);
              setError('');
            }}
          >
            Use sample
          </button>
        )}
      </div>
      <label>
        Wireshark CSV
        <input aria-label="Wireshark CSV"
          disabled={reading}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = '';
          }}
        />
      </label>
      <p className={s.muted}>
        Only Protocol and Length are used. Up to 20,000 rows or 1 MiB. No live capture.
      </p>
      {error && (
        <p role="alert" className={s.warn}>
          {error}
        </p>
      )}
    </div>
  );
}
