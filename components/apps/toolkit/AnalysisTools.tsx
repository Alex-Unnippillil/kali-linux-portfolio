import React from 'react';
import { CaptureStats, DnsHealth, SessionReview, StorageMap } from './AnalysisSamples';
import { BackupCalendar, FileIntegrity, RedactionDesk, TimeConverter } from './AnalysisLocal';
import type { Retention } from './toolTime';

const tools = new Map([
  ['storage-map', StorageMap],
  ['session-review', SessionReview],
  ['capture-stats', CaptureStats],
  ['dns-health', DnsHealth],
  ['redaction-desk', RedactionDesk],
  ['file-integrity', FileIntegrity],
  ['time-converter', TimeConverter],
]);

export default function AnalysisTools({ id, retention }: { id: string; retention?: Retention }) {
  if (id === 'backup-calendar') return <BackupCalendar retention={retention} />;
  const Tool = tools.get(id);
  return Tool ? <Tool /> : <p role="alert">Unknown utility.</p>;
}
