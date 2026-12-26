import React, { useState, useEffect } from 'react';
import lab from '../Simulation.module.css';
import LabMode from '../../LabMode';
import CommandBuilder from '../../CommandBuilder';
import FixturesLoader from '../../FixturesLoader';
import ResultViewer from '../../ResultViewer';
import ExplainerPane from '../../ExplainerPane';

// Keep the read-only examples in this lazy-loaded app chunk.
import suricata from '../../../public/fixtures/suricata.json';
import zeek from '../../../public/fixtures/zeek.json';
import sigma from '../../../public/fixtures/sigma.json';
import mitre from '../../../public/fixtures/mitre.json';

const sampleText = 'This file contains a MALWARE string for demo purposes.';

const tabs = [
  { id: 'repeater', label: 'Repeater' },
  { id: 'suricata', label: 'Suricata Logs' },
  { id: 'zeek', label: 'Zeek Logs' },
  { id: 'sigma', label: 'Sigma Explorer' },
  { id: 'yara', label: 'YARA Tester' },
  { id: 'mitre', label: 'MITRE ATT&CK' },
  { id: 'fixtures', label: 'Fixtures' },
];

export default function SecurityTools() {
  const [active, setActive] = useState('repeater');
  const [query, setQuery] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [fixtureData, setFixtureData] = useState([]);

  const [yaraRule, setYaraRule] = useState('rule Demo { strings: $a = "MALWARE" condition: $a }');
  const [yaraResult, setYaraResult] = useState('');
  const runYara = () => {
    // One case-sensitive literal against this page's fixed sample only.
    const match = /^\s*rule\s+\w+\s*\{\s*strings:\s*\$a\s*=\s*"([^"\\\r\n]+)"\s*condition:\s*\$a\s*\}\s*$/.exec(yaraRule);
    if (!match) {
      setYaraResult('Use the example format with one quoted value for $a.');
      return;
    }
    const matched = sampleText.includes(match[1]);
    setYaraResult(matched ? 'Demo rule matched sample.txt' : 'No matches');
  };

  // Lab access gate
  useEffect(() => {
    try {
      const ok = localStorage.getItem('security-tools-lab-ok');
      setAuthorized(ok === 'true');
    } catch {
      setAuthorized(false);
    }
  }, []);

  const acceptLab = () => {
    try {
      localStorage.setItem('security-tools-lab-ok', 'true');
    } catch {
      // ignore
    }
    setAuthorized(true);
  };

  // Global search results
  const lower = query.toLowerCase();
  const suricataResults = lower ? suricata.filter(log => JSON.stringify(log).toLowerCase().includes(lower)) : [];
  const zeekResults = lower ? zeek.filter(log => JSON.stringify(log).toLowerCase().includes(lower)) : [];
  const sigmaResults = lower ? sigma.filter(rule => JSON.stringify(rule).toLowerCase().includes(lower)) : [];
  const mitreRows = (mitre?.tactics || []).flatMap((tactic) =>
    (tactic.techniques || []).map((technique) => ({
      tacticId: tactic.id,
      tacticName: tactic.name,
      techniqueId: technique.id,
      techniqueName: technique.name,
    }))
  );
  const mitreResults = lower
    ? mitreRows.filter((row) => JSON.stringify(row).toLowerCase().includes(lower))
    : [];
  const yaraMatch = lower && sampleText.toLowerCase().includes(lower);
  const hasResults =
    suricataResults.length ||
    zeekResults.length ||
    sigmaResults.length ||
    mitreResults.length ||
    (yaraMatch ? 1 : 0);

  const tabButton = (t) => (
    <button
      key={t.id}
      aria-pressed={active === t.id}
      onClick={() => setActive(t.id)}
      className={`px-2 py-1 text-xs ${active === t.id ? 'bg-sky-300 text-slate-950 rounded-lg' : 'bg-slate-800 text-slate-100 rounded-lg'} mr-1 mb-2`}
    >
      {t.label}
    </button>
  );

  if (!authorized) {
    return (
      <div className={`${lab.lab} ${lab.page} ${lab.center}`}>
        <section className={`${lab.panel} space-y-4`}>
          <p className={lab.caption}>Offline samples</p>
          <h2 className={lab.title}>Security lab</h2>
          <p className={lab.copy}>Browse sample alerts, search training logs and compare reports in your browser.</p>
          <p className={lab.copy}>
            Security tools are for lab use only. Review{' '}
            <a
              href="https://csrc.nist.gov/publications/detail/sp/800-115/final"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              NIST SP 800-115
            </a>{' '}
            and{' '}
            <a
              href="https://owasp.org/www-project-web-security-testing-guide/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              OWASP Testing Guide
            </a>{' '}
            before proceeding.
          </p>
          <button
            onClick={acceptLab}
            className={`${lab.action} w-full`}
          >
            Enter Lab
          </button>
        </section>
      </div>
    );
  }

  return (
    <LabMode>
      <div className={`${lab.lab} flex h-full w-full flex-col gap-3 overflow-auto p-3 text-white lg:flex-row`}>
        <div className="flex-1 min-w-0 min-h-0 space-y-2 overflow-auto pr-0 lg:pr-3">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search all tools"
            className={lab.field}
            aria-label="Search tools"
          />
          {query ? (
            <div className="space-y-3 text-xs">
              {suricataResults.length > 0 && (
                <div className="mb-2">
                  <h3 className="text-sm font-bold">Suricata</h3>
                  <ResultViewer data={suricataResults} defaultTab="parsed" defaultFilter={query} />
                </div>
              )}
              {zeekResults.length > 0 && (
                <div className="mb-2">
                  <h3 className="text-sm font-bold">Zeek</h3>
                  <ResultViewer data={zeekResults} defaultTab="parsed" defaultFilter={query} />
                </div>
              )}
              {sigmaResults.length > 0 && (
                <div className="mb-2">
                  <h3 className="text-sm font-bold">Sigma</h3>
                  <ResultViewer data={sigmaResults} defaultTab="parsed" defaultFilter={query} />
                </div>
              )}
              {mitreResults.length > 0 && (
                <div className="mb-2">
                  <h3 className="text-sm font-bold">MITRE ATT&CK</h3>
                  <ResultViewer data={mitreResults} defaultTab="parsed" defaultFilter={query} />
                </div>
              )}
              {yaraMatch && (
                <div className="mb-2">
                  <h3 className="text-sm font-bold">YARA Sample</h3>
                  <div>Sample text contains &quot;{query}&quot;</div>
                </div>
              )}
              {!hasResults && <div>No results found.</div>}
            </div>
          ) : (
            <>
              <p className="text-xs mb-2">All tools are static demos. No external traffic.</p>
              <div className="mb-2 flex flex-wrap gap-2">{tabs.map(tabButton)}</div>

              {active === 'repeater' && (
                <div>
                  <CommandBuilder
                    doc="Build a curl command. Output is copy-only and not executed."
                    build={({ target = '', opts = '' }) => `curl ${opts} ${target}`.trim()}
                  />
                </div>
              )}

              {active === 'suricata' && (
                <div>
                  <p className="text-xs mb-2">Sample Suricata alerts from local JSON fixture.</p>
                  <ResultViewer data={suricata} defaultTab="parsed" />
                </div>
              )}

              {active === 'zeek' && (
                <div>
                  <p className="text-xs mb-2">Sample Zeek logs from local JSON fixture.</p>
                  <ResultViewer data={zeek} defaultTab="parsed" />
                </div>
              )}

              {active === 'sigma' && (
                <div>
                  <p className="text-xs mb-2">Static Sigma rules loaded from fixture.</p>
                  <ResultViewer data={sigma} defaultTab="parsed" />
                </div>
              )}

              {active === 'yara' && (
                <div>
                  <p className="text-xs mb-2">Edit the quoted text in the example rule. This demo compares one case-sensitive phrase with the read-only sample.</p>
                  <textarea
                    value={yaraRule}
                    onChange={e => { setYaraRule(e.target.value); setYaraResult(''); }}
                    className="h-24 w-full p-1 text-black"
                    aria-label="Edit YARA rule"
                  />
                  <div className="text-xs mt-2 mb-1">Sample file:</div>
                  <textarea
                    value={sampleText}
                    readOnly
                    className="h-24 w-full p-1 text-black"
                    aria-label="Sample file contents"
                  />
                  <button onClick={runYara} className={`${lab.action} mt-2`}>Scan</button>
                  {yaraResult && <div role="status" className="mt-2 text-xs">{yaraResult}</div>}
                </div>
              )}

              {active === 'mitre' && (
                <div>
                  <p className="text-xs mb-2">Mini MITRE ATT&CK navigator from static data.</p>
                  <ResultViewer data={mitreRows} defaultTab="parsed" />
                </div>
              )}

              {active === 'fixtures' && (
                <div className="flex flex-col gap-3 lg:flex-row">
                  <div className="w-full pr-0 lg:w-1/2 lg:pr-2">
                    <FixturesLoader onData={setFixtureData} />
                  </div>
                  <div className="w-full lg:w-1/2">
                    <ResultViewer data={fixtureData} />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        <div className="min-w-0 flex-shrink-0 overflow-hidden lg:w-64">
          <ExplainerPane
            lines={["Use this lab to explore static security data."]}
            resources={[
              { label: 'NIST SP 800-115', url: 'https://csrc.nist.gov/publications/detail/sp/800-115/final' },
              { label: 'OWASP Testing Guide', url: 'https://owasp.org/www-project-web-security-testing-guide/' },
            ]}
          />
        </div>
      </div>
    </LabMode>
  );
}
