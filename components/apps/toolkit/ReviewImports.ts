export const importLimit = 1024 * 1024;
export class ImportIssue extends Error {}
export type PackageRow = [name: string, version: string, licenses: string[], type: string];

function checkSize(text: string) {
  if (text.length > importLimit || new Blob([text]).size > importLimit) {
    throw new ImportIssue('Use a file or paste up to 1 MiB.');
  }
  if (!text.trim()) throw new ImportIssue('Choose a file or paste some records first.');
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function json(text: string, error: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Native parse errors may quote parts of a private record.
    throw new ImportIssue(error);
  }
}

function field(value: unknown, label: string) {
  const cleaned = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, ' ').trim() : '';
  if (!cleaned || cleaned.length > 180) throw new ImportIssue(label + ' must contain 1–180 characters.');
  return cleaned;
}

function readLicenses(value: unknown, label: string) {
  if (value === undefined) return ['Unspecified'];
  if (!Array.isArray(value) || value.length > 8) throw new ImportIssue(label + ' needs a list of up to eight licenses.');
  if (value.length === 0) return ['Unspecified'];
  return Array.from(new Set(value.map(entry => {
    if (!record(entry)) throw new ImportIssue(label + ' has an invalid license.');
    const license = record(entry.license) ? entry.license.id ?? entry.license.name : entry.expression;
    return field(license, label + ' license');
  })));
}

export function parseBom(text: string): PackageRow[] {
  checkSize(text);
  const input = json(text, 'Invalid JSON. Check the CycloneDX document.');
  if (!record(input) || input.bomFormat !== 'CycloneDX' || !Array.isArray(input.components) || !input.components.length) {
    throw new ImportIssue('Expected a CycloneDX document with a nonempty components array.');
  }
  const rows: PackageRow[] = [];
  function append(entries: unknown[], depth: number) {
    if (depth > 12) throw new ImportIssue('Use up to 12 levels of nested components.');
    for (const entry of entries) {
      if (rows.length >= 500) throw new ImportIssue('Use at most 500 components, including nested ones.');
      const label = 'Component ' + (rows.length + 1);
      if (!record(entry)) throw new ImportIssue(label + ' must be a JSON object.');
      rows.push([
        field(entry.name, label + ' name'),
        field(entry.version ?? 'Unspecified', label + ' version'),
        readLicenses(entry.licenses, label),
        field(entry.type ?? 'Unspecified', label + ' type'),
      ]);
      if (entry.components !== undefined) {
        if (!Array.isArray(entry.components)) throw new ImportIssue(label + ' has an invalid components list.');
        if (entry.components.length) append(entry.components, depth + 1);
      }
    }
  }
  append(input.components, 1);
  return rows;
}

export function csvCell(value: string) {
  // Normalize for the prefix check only. Preserve identifiers in the exported cell.
  const dangerous = /^[=+@-]/.test(value.normalize('NFKC').trimStart());
  const safe = dangerous ? "'" + value : value;
  return /[",;\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

type Unit = {
  name: string;
  events: number;
  errors: number;
  warnings: number;
  unknown: number;
  latest: number | null;
};

function integer(value: unknown, max: number) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= max ? n : null;
}

export function parseJournal(text: string): Unit[] {
  checkSize(text);
  const lines = text.trimEnd().split(/\r?\n/);
  if (lines.length > 2000) throw new ImportIssue('Use up to 2,000 lines per review.');
  // The temporary map is the only place where raw unit names are retained.
  const units = new Map<string, Unit>();
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const label = 'Line ' + (i + 1);
    if (line.length > 65536) throw new ImportIssue(label + ' exceeds 65,536 characters.');
    const item = json(line, label + ' must contain one JSON object.');
    if (!record(item)) throw new ImportIssue(label + ' must contain one JSON object.');
    const source = item.UNIT ?? item._SYSTEMD_USER_UNIT ?? item._SYSTEMD_UNIT;
    if (typeof source !== 'string' || !source.trim() || source.length > 256) {
      throw new ImportIssue(label + ' needs a valid UNIT, _SYSTEMD_USER_UNIT or _SYSTEMD_UNIT.');
    }
    const severity = integer(item.PRIORITY, 7);
    const micros = integer(item.__REALTIME_TIMESTAMP, Number.MAX_SAFE_INTEGER);
    if (item.PRIORITY !== undefined && severity === null) throw new ImportIssue(label + ' needs a priority from 0 to 7.');
    if (item.__REALTIME_TIMESTAMP !== undefined && micros === null) {
      throw new ImportIssue(label + ' needs a numeric microsecond timestamp.');
    }
    const unit = units.get(source) ?? {
      name: 'Unit ' + String(units.size + 1).padStart(2, '0'),
      events: 0, errors: 0, warnings: 0, unknown: 0, latest: null,
    };
    unit.events++;
    if (severity === null) unit.unknown++;
    else if (severity <= 3) unit.errors++;
    else if (severity === 4) unit.warnings++;
    if (micros !== null) unit.latest = Math.max(unit.latest ?? 0, Math.floor(micros / 1000));
    units.set(source, unit);
    if (units.size > 250) throw new ImportIssue('Use up to 250 distinct units per review.');
  }
  return Array.from(units.values());
}
