import React from 'react';
import { CaptureStats, DnsHealth, SessionReview, StorageMap } from './AnalysisSamples';
import { BackupCalendar, FileIntegrity, RedactionDesk, TimeConverter } from './AnalysisLocal';

const tools = new Map([
  ['storage-map', StorageMap],
  ['session-review', SessionReview],
  ['capture-stats', CaptureStats],
  ['dns-health', DnsHealth],
  ['redaction-desk', RedactionDesk],
  ['backup-calendar', BackupCalendar],
  ['file-integrity', FileIntegrity],
  ['time-converter', TimeConverter],
]);

export default function AnalysisTools({ id }: { id: string }) {
  const Tool = tools.get(id);
  return Tool ? <Tool /> : <p role="alert">Unknown utility.</p>;
}
