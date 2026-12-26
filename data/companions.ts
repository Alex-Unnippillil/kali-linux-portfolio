import { toolkit } from './toolkit';
import { desktopLabs } from './desktopLabs';

const groups: Record<string, string[]> = {
  wireshark: ['capture-stats', 'log-timeline'],
  'capture-stats': ['log-timeline', 'case-notes'],
  'log-timeline': ['time-converter', 'case-notes'],
  'case-notes': ['redaction-desk', 'log-timeline'],
  'checksum-manifest': ['file-integrity', 'file-signature'],
  'file-integrity': ['checksum-manifest', 'file-signature'],
  'file-signature': ['file-integrity', 'case-notes'],
  'time-converter': ['log-timeline', 'text-formats'],
  'text-formats': ['redaction-desk', 'case-notes'],
  'job-journal': ['log-timeline', 'time-converter'],
  'redaction-desk': ['case-notes', 'image-privacy'],
  'backup-calendar': ['file-integrity', 'storage-map'],
  'image-privacy': ['file-signature', 'redaction-desk'],
  'storage-map': ['backup-calendar', 'job-journal'],
  'access-policy': ['mode-inspector', 'session-review'],
  'session-review': ['access-policy', 'log-timeline'],
  'desktop-folder-security': ['log-timeline', 'file-integrity'],
  'evidence-vault': ['checksum-manifest', 'case-notes'],
  autopsy: ['file-signature', 'log-timeline'],
  volatility: ['log-timeline', 'case-notes'],
  files: ['file-integrity', 'file-signature'],
  notepad: ['redaction-desk', 'text-formats'],
  vscode: ['component-ledger', 'text-formats'],
  terminal: ['mode-inspector', 'job-journal'],
  camera: ['image-privacy'],
};

const all = [...toolkit, ...desktopLabs];
const lookup = new Map<string, (typeof all)[number]>(all.map((a) => [a.id, a]));

/** Offer related work in a separate window without transferring any user input. */
export function companions(id: string) {
  const links = Object.prototype.hasOwnProperty.call(groups, id) ? groups[id] : undefined;
  if (links) return links.flatMap((key) => lookup.get(key) ?? []);
  const source = lookup.get(id);
  if (!source) return [];
  return all.filter((a) => a.topic === source.topic && a.id !== id).slice(0, 2);
}
