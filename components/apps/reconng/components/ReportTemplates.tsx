import React, { useMemo, useState } from 'react';
import usePersistentState from '../../../../hooks/usePersistentState';
import defaultTemplates from '../../../../templates/export/report-templates.json';

interface Finding {
  title: string;
  description: string;
  severity: string;
}

const mockFindings: Finding[] = [
  {
    title: 'Open Port 80',
    description: 'HTTP service detected on port 80',
    severity: 'Low',
  },
  {
    title: 'Deprecated TLS Version',
    description: 'Server supports TLS 1.0',
    severity: 'Medium',
  },
  {
    title: 'SQL Injection',
    description: 'User parameter vulnerable to injection',
    severity: 'High',
  },
];

interface TemplateDef {
  name: string;
  template: string;
}

const renderTemplate = (tpl: string, findings: Finding[]) =>
  tpl.replace(/{{#findings}}([\s\S]*?){{\/findings}}/, (_, segment) =>
    findings
      .map((f, i) =>
        segment
          .replace(/{{index}}/g, String(i + 1))
          .replace(/{{title}}/g, f.title)
          .replace(/{{severity}}/g, f.severity)
          .replace(/{{description}}/g, f.description),
      )
      .join(''),
  );

export default function ReportTemplates() {
  const [templateData, setTemplateData] = useState<Record<string, TemplateDef>>(defaultTemplates);
  const keys = Object.keys(templateData);
  const [template, setTemplate] = usePersistentState('reconng-report-template', keys[0]);

  const templateKey = keys.includes(template) ? template : keys[0];
  const report = useMemo(
    () => renderTemplate(templateData[templateKey].template, mockFindings),
    [templateKey, templateData],
  );

  const exportReport = () => {
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateKey}-report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [showDialog, setShowDialog] = useState(false);

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result as string) as Record<string, TemplateDef>;
        setTemplateData(parsed);
        const first = Object.keys(parsed)[0];
        if (first) setTemplate(first);
      } catch {
        // ignore parse errors
      }
    };
    reader.readAsText(file);
  };

  const shareJson = JSON.stringify(templateData, null, 2);
  const copyShare = () => {
    try {
      navigator.clipboard.writeText(shareJson);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex min-h-52 min-w-0 flex-1 flex-col">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <label htmlFor="template">Template</label>
        <select
          id="template"
          value={templateKey}
          onChange={(e) => setTemplate(e.target.value)}
          className="min-h-11 min-w-0 grow basis-36 rounded bg-gray-800 px-2 py-1"
        >
          {Object.entries(templateData).map(([key, t]) => (
            <option key={key} value={key}>
              {t.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={exportReport}
          className="bg-blue-600 hover:bg-blue-500 px-2 py-1 rounded"
        >
          Export
        </button>
        <button
          type="button"
          onClick={() => setShowDialog(true)}
          className="bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded"
        >
          Import/Share
        </button>
      </div>
      <pre className="flex-1 bg-black p-2 overflow-auto whitespace-pre-wrap text-sm">
        {report}
      </pre>
      {showDialog && (
        <dialog open className="max-h-full w-full max-w-md overflow-auto rounded bg-gray-800 p-4 text-white">
          <p className="mb-2">Import templates (JSON)</p>
          <input aria-label="Import templates (JSON)" type="file" accept="application/json" onChange={handleImport} />
          <p className="mt-4 mb-2">Share templates</p>
          <textarea
            aria-label="Share templates"
            readOnly
            value={shareJson}
            className="h-40 w-full rounded bg-gray-900 p-2 text-white"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyShare}
              className="bg-blue-600 hover:bg-blue-500 px-2 py-1 rounded"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => setShowDialog(false)}
              className="bg-gray-600 hover:bg-gray-500 px-2 py-1 rounded"
            >
              Close
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}

