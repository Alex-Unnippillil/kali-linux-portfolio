import lab from '../Simulation.module.css';
import React, { useEffect, useRef, useState } from 'react';

// Sample module catalog for demo purposes only
const MODULE_CATALOG = [
  {
    path: 'post/multi/recon/local_exploit_suggester',
    description:
      'Examines the target system to suggest potential local privilege escalation exploits.',
    options: [{ name: 'SESSION', label: 'Session ID', value: '1' }],
    sampleOutput:
      '# Running local_exploit_suggester\n[*] Checking target...\n[+] Found 0-day privilege escalation path',
  },
  {
    path: 'post/windows/manage/enable_rdp',
    description: 'Enables Remote Desktop Protocol on the target Windows system.',
    options: [{ name: 'SESSION', label: 'Session ID', value: '1' }],
    sampleOutput:
      '# Running enable_rdp\n[*] RDP is already enabled\n[+] Operation completed successfully',
  },
  {
    path: 'post/linux/gather/enum_network',
    description:
      'Collects network interface and routing information from a Linux host.',
    options: [{ name: 'SESSION', label: 'Session ID', value: '1' }],
    sampleOutput:
      '# Running enum_network\n[*] Gathering network info\n[+] Interface eth0 192.168.0.5',
  },
];

// Escape text for clipboard copy
const escapeText = (text) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Build a tree structure from module paths
const buildTree = (catalog) => {
  const root = {};
  catalog.forEach((mod) => {
    const parts = mod.path.split('/').slice(1); // drop "post"
    let node = root;
    parts.forEach((part, idx) => {
      if (!node[part]) node[part] = {};
      if (idx === parts.length - 1) {
        node[part].module = mod;
      } else {
        node[part].children = node[part].children || {};
        node = node[part].children;
      }
    });
  });
  return root;
};

const Tree = ({ data, onSelect, depth = 0 }) => (
  <ul className="pl-0 list-none">
    {Object.entries(data).map(([name, node]) => (
      <TreeNode
        key={name}
        name={name}
        node={node}
        onSelect={onSelect}
        depth={depth}
      />
    ))}
  </ul>
);

const TreeNode = ({ name, node, onSelect, depth }) => {
  const indent = depth * 6;
  if (node.module) {
    return (
      <li>
        <button
          onClick={() => onSelect(node.module)}
          className="w-full min-h-9 text-left text-sky-200 hover:underline"
          style={{ paddingLeft: indent }}
        >
          {name}
        </button>
      </li>
    );
  }
  return (
    <li>
      <details>
        <summary
          className="cursor-pointer py-1.5 text-sm"
          style={{ paddingLeft: indent }}
        >
          {name}
        </summary>
        <Tree data={node.children} onSelect={onSelect} depth={depth + 1} />
      </details>
    </li>
  );
};

const MsfPostApp = () => {
  const [selectedModule, setSelectedModule] = useState(null);
  const [params, setParams] = useState({});
  const [output, setOutput] = useState('');
  const [reviewIndex, setReviewIndex] = useState(0);
  const [steps, setSteps] = useState([
    { label: 'Gather System Info', review: 'Identify the system described in the sample record.', done: false },
    { label: 'Escalate Privileges', review: 'Check whether the recorded access change was authorized.', done: false },
    { label: 'Establish Persistence', review: 'Flag unexpected configuration changes for review.', done: false },
    { label: 'Cleanup Traces', review: 'Document gaps in the record and preserve your review notes.', done: false },
  ]);
  const [liveMessage, setLiveMessage] = useState('');
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReduceMotion(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const timer = useRef(null);
  const frame = useRef(null);
  const stopPlayback = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (timer.current !== null) clearTimeout(timer.current);
    frame.current = null;
    timer.current = null;
  };
  useEffect(() => stopPlayback, []);

  const treeData = buildTree(MODULE_CATALOG);

  const selectModule = (mod) => {
    stopPlayback();
    setSteps(prev => prev.map(step => ({ ...step, done: false })));
    setLiveMessage('');
    setReviewIndex(0);
    setSelectedModule(mod);
    const initial = {};
    mod.options?.forEach((o) => {
      initial[o.name] = o.value || '';
    });
    setParams(initial);
    setOutput('');
  };

  const handleParamChange = (name, value) =>
    setParams((prev) => ({ ...prev, [name]: value }));

  // Show a single local playback. Capture each index before queuing React
  // updates so the last line and final progress marker cannot be skipped.
  const runModule = () => {
    if (!selectedModule) return;
    stopPlayback();
    const lines = selectedModule.sampleOutput.split('\n');
    const showLine = index => {
      setOutput(lines.slice(0, index + 1).join('\n'));
      if (index + 1 < lines.length) timer.current = setTimeout(() => showLine(index + 1), 500);
    };
    const showStep = index => {
      setSteps(prev => prev.map((step, i) => ({ ...step, done: i <= index })));
      setLiveMessage(steps[index].label + ' completed');
      if (index + 1 < steps.length) frame.current = requestAnimationFrame(() => showStep(index + 1));
    };
    showLine(reduceMotion ? lines.length - 1 : 0);
    showStep(reduceMotion ? steps.length - 1 : 0);
  };

  const copyAsCode = async () => {
    if (!output) return;
    const escaped = escapeText(output);
    const codeBlock = '```\n' + escaped + '\n```';
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(codeBlock);
        setLiveMessage('Sample copied.');
      } catch {
        setLiveMessage('Clipboard unavailable. Select the text to copy it.');
      }
    }
  };

  return (
    <div className={`${lab.lab} ${lab.page}`}>
      <h2 className="text-lg mb-2">Metasploit Post Modules</h2>
      <p className="mb-2 text-xs text-gray-300">Offline lesson. The checklist tracks sample playback automatically.</p>
      <div className={lab.lessons}>
        <div className={`${lab.panel} overflow-auto`}>
          <Tree data={treeData} onSelect={selectModule} />
        </div>
        <div className="flex min-w-0 flex-col">
          {selectedModule ? (
            <div>
              <h3 className="text-md font-semibold mb-1">
                {selectedModule.path}
              </h3>
              <p className="text-sm text-gray-400 mb-2">
                {selectedModule.description}
              </p>
              {selectedModule.options?.map((opt) => (
                <label key={opt.name} className="block mb-2">
                  {opt.label}
                  <input
                    className="w-full p-1 bg-gray-800 rounded mt-1"
                    aria-label={opt.label}
                    value={params[opt.name] || ''}
                    onChange={(e) => handleParamChange(opt.name, e.target.value)}
                  />
                </label>
              ))}
              <button
                onClick={runModule}
                className="mt-2 px-3 py-1 bg-blue-600 rounded"
              >
                Run
              </button>
            </div>
          ) : (
            <p className="text-gray-400">Select a module to view details.</p>
          )}
          <pre className="mt-4 min-h-24 flex-1 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-sm text-slate-300">
            {output || 'Playback output will appear here.'}
          </pre>
          <button
            disabled={!output}
            onClick={copyAsCode}
            className={`${lab.secondary} mt-2 self-start`}
          >
            Copy as code
          </button>
        </div>
      </div>
      <div className="sr-only" aria-live="polite" role="status">
        {liveMessage}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={lab.secondary} onClick={() => setReviewIndex(reviewIndex - 1)} disabled={reviewIndex === 0}>Previous</button>
        <button type="button" className={lab.secondary} onClick={() => setReviewIndex(reviewIndex + 1)} disabled={reviewIndex === steps.length - 1}>Next</button>
      </div>
      <p role="status" className="my-2 text-sm">
        Stage {reviewIndex + 1} of {steps.length} · {steps[reviewIndex].label}. {steps[reviewIndex].review}
      </p>
      <ul
        className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-2"
        role="list"
        aria-label="Post-exploitation checklist"
      >
        {steps.map((step, index) => (
          <li
            key={step.label}
            aria-current={index === reviewIndex ? 'step' : undefined}
            className={`flex items-center space-x-2 rounded p-1 ${index === reviewIndex ? 'bg-sky-400/20 ring-1 ring-inset ring-sky-300/50' : ''}`}
          >
            <input
              type="checkbox"
              checked={step.done}
              aria-label={step.label}
              disabled
              className="form-checkbox h-4 w-4 text-green-500 rounded"
            />
            <span className={index === reviewIndex ? 'text-sky-100' : step.done ? 'text-green-400' : 'text-gray-400'}>
              {step.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default MsfPostApp;

