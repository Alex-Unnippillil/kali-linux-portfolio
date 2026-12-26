import React, { useRef, useState } from 'react';
import { colorDefinitions } from '../../../components/apps/wireshark/colorDefs';

interface Rule {
  expression: string;
  color: string;
}

interface Props {
  rules: Rule[];
  onChange: (rules: Rule[]) => void;
}

const ColorRuleEditor: React.FC<Props> = ({ rules, onChange }) => {
  const [notice, report] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleRuleChange = (
    index: number,
    field: keyof Rule,
    value: string
  ) => {
    const updated = rules.map((r, i) => (i === index ? { ...r, [field]: value } : r));
    onChange(updated);
  };

  const handleAdd = () => {
    onChange([...rules, { expression: '', color: '' }]);
  };

  const handleRemove = (index: number) => {
    onChange(rules.filter((_, i) => i !== index));
  };

  const handleExport = async () => {
    const json = JSON.stringify(rules, null, 2);
    if (navigator?.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(json);
        report('Rules copied.');
        return;
      } catch {
        report('Clipboard unavailable. Downloaded JSON instead.');
      }
    }
    if (typeof URL.createObjectURL === 'function') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'color-rules.json';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      e.target.value = '';
      if (file.size > 65536) { report('Choose a JSON file up to 64 KiB.'); return; }
      const reader = new FileReader();
      reader.onerror = () => report('Unable to read the selected rules.');
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result as string);
          if (!Array.isArray(parsed) || parsed.length > 100 || !parsed.every(r =>
            typeof r?.expression === 'string' && r.expression.length <= 256 &&
            colorDefinitions.some(c => c.name === r.color))) throw new Error();
          onChange(parsed.map(({expression,color}) => ({expression,color})));
          report('Imported ' + parsed.length + ' rules.');
        } catch {
          report('Invalid rules. Use up to 100 expressions with a supported color.');
        }
      };
      reader.readAsText(file);
    }
  };

  const triggerImport = () => fileRef.current?.click();

  return (
    <div className="flex flex-col space-y-1">
      <span role="status">{notice}</span>
      {rules.map((rule, i) => (
        <div key={i} className="flex space-x-1">
          <input
            value={rule.expression}
            onChange={(e) => handleRuleChange(i, 'expression', e.target.value)}
            aria-label="Filter expression" maxLength={256} placeholder="Filter expression"
            className="px-1 py-0.5 bg-gray-800 rounded text-white text-xs"
          />
          <select
            value={rule.color}
            onChange={(e) => handleRuleChange(i, 'color', e.target.value)}
            aria-label="Color"
            className="px-1 py-0.5 bg-gray-800 rounded text-white text-xs"
          >
            <option value="">Select color</option>
            {colorDefinitions.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={() => handleRemove(i)}
            aria-label="Remove rule"
            className="px-1 py-0.5 bg-gray-700 rounded text-xs"
            type="button"
          >
            ✕
          </button>
        </div>
      ))}
      <div className="flex space-x-1">
        <button
          onClick={handleAdd}
          type="button"
          className="px-1 py-0.5 bg-gray-700 rounded text-xs"
        >
          Add rule
        </button>
        <button
          onClick={triggerImport}
          type="button"
          className="px-1 py-0.5 bg-gray-700 rounded text-xs"
        >
          Import JSON
        </button>
        <button
          onClick={handleExport}
          type="button"
          className="px-1 py-0.5 bg-gray-700 rounded text-xs"
        >
          Export JSON
        </button>
      </div>
      <input
        type="file"
        accept="application/json"
        ref={fileRef}
        onChange={handleImport}
        aria-label="Color rules JSON file"
        className="hidden"
      />
    </div>
  );
};

export default ColorRuleEditor;

