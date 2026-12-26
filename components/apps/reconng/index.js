import lab from '../Simulation.module.css';
import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
} from 'react';
import dynamic from 'next/dynamic';
import usePersistentState from '../../../hooks/usePersistentState';
import ReportTemplates from './components/ReportTemplates';

const CytoscapeComponent = dynamic(
  async () => {
    const cytoscape = (await import('cytoscape')).default;
    const coseBilkent = (await import('cytoscape-cose-bilkent')).default;
    cytoscape.use(coseBilkent);
    return (await import('react-cytoscapejs')).default;
  },
  { ssr: false },
);

// Built-in modules with simple schemas and canned demo data. Network lookups stay disabled so the tool remains offline-only.
const moduleSchemas = {
  'DNS Enumeration': {
    input: 'domain',
    demo: (target) => ({
      output: `DNS records for ${target}\nA\t93.184.216.34`,
      nodes: [
        { data: { id: 'domains', label: 'Domains' } },
        { data: { id: 'ips', label: 'IPs' } },
        { data: { id: 'entities', label: 'Entities' } },
        { data: { id: target, label: target, parent: 'domains', type: 'domain' } },
        {
          data: {
            id: '93.184.216.34',
            label: '93.184.216.34',
            parent: 'ips',
            type: 'ip',
          },
        },
        {
          data: {
            id: 'John Doe',
            label: 'John Doe',
            parent: 'entities',
            type: 'entity',
          },
        },
      ],
      edges: [
        { data: { id: 'e1', source: target, target: '93.184.216.34' } },
        { data: { id: 'e2', source: '93.184.216.34', target: 'John Doe' } },
      ],
    }),
    fetchUrl: (target) =>
      `https://dns.google/resolve?name=${encodeURIComponent(target)}`,
  },
  'WHOIS Lookup': {
    input: 'domain',
    demo: (target) => ({
      output: `WHOIS data for ${target}\nRegistrant: Example Corp`,
      nodes: [
        { data: { id: 'domains', label: 'Domains' } },
        { data: { id: 'entities', label: 'Entities' } },
        { data: { id: target, label: target, parent: 'domains', type: 'domain' } },
        {
          data: {
            id: 'Example Corp',
            label: 'Example Corp',
            parent: 'entities',
            type: 'entity',
          },
        },
      ],
      edges: [
        { data: { id: 'e1', source: target, target: 'Example Corp' } },
      ],
    }),
    fetchUrl: (target) =>
      `https://api.allorigins.win/raw?url=${encodeURIComponent(
        `https://api.hackertarget.com/whois/?q=${target}`,
      )}`,
  },
  'Reverse IP Lookup': {
    input: 'ip',
    demo: (target) => ({
      output: `Domains hosted on ${target}\nexample.com`,
      nodes: [
        { data: { id: 'domains', label: 'Domains' } },
        { data: { id: 'ips', label: 'IPs' } },
        { data: { id: 'entities', label: 'Entities' } },
        {
          data: {
            id: 'example.com',
            label: 'example.com',
            parent: 'domains',
            type: 'domain',
          },
        },
        { data: { id: target, label: target, parent: 'ips', type: 'ip' } },
        {
          data: {
            id: 'John Doe',
            label: 'John Doe',
            parent: 'entities',
            type: 'entity',
          },
        },
      ],
      edges: [
        { data: { id: 'e1', source: 'example.com', target } },
        { data: { id: 'e2', source: target, target: 'John Doe' } },
      ],
    }),
    fetchUrl: (target) =>
      `https://api.allorigins.win/raw?url=${encodeURIComponent(
        `https://api.hackertarget.com/reverseiplookup/?q=${target}`,
      )}`,
  },
};

function GraphText({ workspace }) {
  const nodes = new Map();
  const connections = [];
  workspace.graph.forEach(({ data }) => {
    if (data?.source != null) connections.push(data);
    else if (data?.id != null) nodes.set(data.id, data);
  });

  return (
    <details className={`${lab.panel} my-2`}>
      <summary tabIndex={0} className="cursor-pointer font-semibold">Graph text view</summary>
      <p className="my-1 text-sm" role="status">{workspace.name} · {nodes.size} nodes · {connections.length} connections</p>
      {nodes.size > 0 && (
        <ul className="mb-2 list-inside list-disc text-sm" aria-label="Sample nodes">
          {Array.from(nodes.values(), node => (
            <li key={node.id}>{node.type || 'Group'} · {node.label || node.id}</li>
          ))}
        </ul>
      )}
      {connections.length > 0 && (
        <ul className="list-inside list-disc text-sm" aria-label="Sample connections">
          {connections.map((link, index) => {
            const from = nodes.get(link.source);
            const to = nodes.get(link.target);
            const relation = link.label || (to?.type === 'ip' ? 'points to' : 'is linked to');
            return (
              <li key={index}>{from?.label || link.source} <strong>{relation}</strong> {to?.label || link.target}</li>
            );
          })}
        </ul>
      )}
      {!nodes.size && <p className={lab.copy}>This workspace has no sample graph yet.</p>}
    </details>
  );
}

const modules = Object.keys(moduleSchemas);

const createWorkspace = (index) => ({
  name: `Workspace ${index + 1}`,
  graph: [],
  entities: {
    domain: new Set(),
    ip: new Set(),
    entity: new Set(),
  },
});

const defaultStoredWorkspace = () => ({
  name: 'Workspace 1',
  graph: [],
  entities: {
    domain: [],
    ip: [],
    entity: [],
  },
});

const isValidStoredWorkspace = (workspace) => {
  if (!workspace || typeof workspace !== 'object') return false;
  if (workspace.name != null && typeof workspace.name !== 'string') return false;
  if (workspace.graph != null && !Array.isArray(workspace.graph)) return false;
  if (workspace.entities != null && typeof workspace.entities !== 'object') return false;
  const entities = workspace.entities || {};
  return ['domain', 'ip', 'entity'].every(
    (type) => entities[type] == null || Array.isArray(entities[type]),
  );
};

const isValidStoredWorkspaces = (value) =>
  Array.isArray(value) && value.length > 0 && value.every(isValidStoredWorkspace);

const isFiniteNonNegativeInt = (value) => Number.isInteger(value) && value >= 0;

const serializeWorkspaces = (workspaceList) =>
  workspaceList.map((workspace, index) => ({
    name: typeof workspace.name === 'string' ? workspace.name : `Workspace ${index + 1}`,
    graph: Array.isArray(workspace.graph) ? workspace.graph : [],
    entities: {
      domain: Array.from(workspace.entities?.domain || []),
      ip: Array.from(workspace.entities?.ip || []),
      entity: Array.from(workspace.entities?.entity || []),
    },
  }));

const deserializeWorkspaces = (storedWorkspaces = []) => {
  const hydrated = storedWorkspaces.map((workspace, index) => {
    const fallback = createWorkspace(index);
    return {
      name: typeof workspace?.name === 'string' ? workspace.name : fallback.name,
      graph: Array.isArray(workspace?.graph) ? workspace.graph : [],
      entities: {
        domain: new Set(Array.isArray(workspace?.entities?.domain) ? workspace.entities.domain : []),
        ip: new Set(Array.isArray(workspace?.entities?.ip) ? workspace.entities.ip : []),
        entity: new Set(Array.isArray(workspace?.entities?.entity) ? workspace.entities.entity : []),
      },
    };
  });

  return hydrated.length > 0 ? hydrated : [createWorkspace(0)];
};

const tabStyle = (active) =>
  `rounded-md px-3 py-1 ${active ? 'bg-sky-300 text-slate-950' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'}`;

const ReconNG = () => {
  const [selectedModule, setSelectedModule] = useState(modules[0]);
  const [target, setTarget] = useState('');
  const [output, setOutput] = useState('');
  const [view, setView] = useState('run');
  const [marketplace, setMarketplace] = useState([]);
  const [scriptTags, setScriptTags] = usePersistentState('reconng-script-tags', {});
  const [tagInputs, setTagInputs] = useState({});
  const [apiKeys, setApiKeys] = usePersistentState('reconng-api-keys', {});
  const [showApiKeys, setShowApiKeys] = useState({});
  const [storedWorkspaces, setStoredWorkspaces, , clearStoredWorkspaces] = usePersistentState(
    'reconng-workspaces-v1',
    [defaultStoredWorkspace()],
    isValidStoredWorkspaces,
  );
  const [activeWs, setActiveWs, , clearActiveWs] = usePersistentState(
    'reconng-active-ws-v1',
    0,
    isFiniteNonNegativeInt,
  );
  const [ariaMessage, setAriaMessage] = useState('');
  const [focusedNodeIndex, setFocusedNodeIndex] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [chainData, setChainData] = useState(null);
  const cyRef = useRef(null);

  const workspaces = useMemo(() => deserializeWorkspaces(storedWorkspaces), [storedWorkspaces]);
  const safeActiveWs = Math.min(activeWs, Math.max(workspaces.length - 1, 0));
  const currentWorkspace = workspaces[safeActiveWs] || createWorkspace(0);

  useEffect(() => {
    if (activeWs !== safeActiveWs) {
      setActiveWs(safeActiveWs);
    }
  }, [activeWs, safeActiveWs, setActiveWs]);

  useEffect(() => {
    fetch('/reconng-marketplace.json')
      .then((r) => r.json())
      .then((d) => setMarketplace(d.modules || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (view === 'builder' && !chainData) {
      fetch('/reconng-chain.json')
        .then((r) => r.json())
        .then((d) => setChainData(d))
        .catch(() => {});
    }
  }, [view, chainData]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      setPrefersReducedMotion(mediaQuery.matches);
      const handler = (e) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (cyRef.current) {
      requestAnimationFrame(() => {
        const layout = cyRef.current.layout({
          name: 'cose-bilkent',
          animate: !prefersReducedMotion,
        });
        layout.run();
        const nodes = cyRef.current.nodes().filter((n) => !n.isParent());
        nodes.unselect();
        nodes[0]?.select();
      });
    }
    const nodeCount = currentWorkspace.graph.filter((el) => !el.data?.source).length;
    const edgeCount = currentWorkspace.graph.filter((el) => el.data?.source).length;
    setAriaMessage(`Graph updated with ${nodeCount} nodes and ${edgeCount} edges.`);
    setFocusedNodeIndex(0);
  }, [currentWorkspace.graph, prefersReducedMotion]);

  const allModules = useMemo(() => [...modules, ...marketplace], [marketplace]);

  const stylesheet = useMemo(
    () => [
      {
        selector: 'node',
        style: {
          'background-color': '#888',
          color: '#fff',
          label: 'data(label)',
        },
      },
      {
        selector: 'node[type="domain"]',
        style: {
          'background-color': '#1f77b4',
          shape: 'round-rectangle',
        },
      },
      {
        selector: 'node[type="ip"]',
        style: {
          'background-color': '#ff7f0e',
          shape: 'rectangle',
        },
      },
      {
        selector: 'node[type="entity"]',
        style: {
          'background-color': '#006400',
          shape: 'diamond',
        },
      },
      {
        selector: 'edge',
        style: {
          width: 2,
          'line-color': '#ccc',
          'target-arrow-color': '#ccc',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
        },
      },
      {
        selector: '$node > node',
        style: {
          padding: '10px',
          'background-opacity': 0.1,
          'border-color': '#555',
        },
      },
    ],
    [],
  );

  const updateWorkspace = (updater) => {
    setStoredWorkspaces((stored) => {
      const runtime = deserializeWorkspaces(stored);
      const index = Math.min(safeActiveWs, Math.max(runtime.length - 1, 0));
      runtime[index] = updater(runtime[index]);
      return serializeWorkspaces(runtime);
    });
  };

  const addEntities = (nodes) => {
    updateWorkspace((ws) => {
      const entities = {
        domain: new Set(ws.entities.domain),
        ip: new Set(ws.entities.ip),
        entity: new Set(ws.entities.entity),
      };
      nodes.forEach((n) => {
        if (n.data.type && n.data.label) {
          entities[n.data.type].add(n.data.label);
        }
      });
      return { ...ws, entities };
    });
  };

  const executeModule = async (moduleName, input) => {
    const schema = moduleSchemas[moduleName];
    const demo = schema.demo(input);
    const text = `${demo.output}\n\nDemo mode: outbound reconnaissance requests are disabled; results come from deterministic local data.`;
    return { text, nodes: demo.nodes, edges: demo.edges };
  };

  const runModule = async () => {
    if (!target) return;
    const result = await executeModule(selectedModule, target);
    setOutput(result.text);
    addEntities(result.nodes);
    updateWorkspace((ws) => ({ ...ws, graph: [...result.nodes, ...result.edges] }));
  };

  const topologicalSort = (nodes, edges) => {
    const idMap = new Map(nodes.map((n) => [n.data.id, n]));
    const graph = new Map();
    const inDegree = new Map();
    nodes.forEach((n) => {
      graph.set(n.data.id, []);
      inDegree.set(n.data.id, 0);
    });
    edges.forEach((e) => {
      graph.get(e.data.source).push(e.data.target);
      inDegree.set(e.data.target, inDegree.get(e.data.target) + 1);
    });
    const queue = [];
    inDegree.forEach((deg, id) => {
      if (deg === 0) queue.push(id);
    });
    const order = [];
    while (queue.length) {
      const id = queue.shift();
      order.push(idMap.get(id));
      graph.get(id).forEach((nbr) => {
        inDegree.set(nbr, inDegree.get(nbr) - 1);
        if (inDegree.get(nbr) === 0) queue.push(nbr);
      });
    }
    return order;
  };

  const runChain = async () => {
    if (!chainData || !target) return;
    setOutput('Running module chain...');
    const order = topologicalSort(chainData.chain.nodes, chainData.chain.edges);
    const artifacts = {
      domain: new Set([target]),
      ip: new Set([target]),
      entity: new Set(),
    };
    let combinedNodes = [];
    let combinedEdges = [];
    let texts = [];
    for (const node of order) {
      const moduleName = node.data.label;
      const schema = moduleSchemas[moduleName];
      if (!schema) continue;
      const input = artifacts[schema.input].values().next().value;
      if (!input) continue;
      const result = await executeModule(moduleName, input);
      texts.push(result.text);
      combinedNodes = combinedNodes.concat(result.nodes);
      combinedEdges = combinedEdges.concat(result.edges);
      result.nodes.forEach((n) => {
        if (n.data.type && n.data.label) {
          artifacts[n.data.type].add(n.data.label);
        }
      });
    }
    if (combinedNodes.length) {
      addEntities(combinedNodes);
      updateWorkspace((ws) => ({ ...ws, graph: [...combinedNodes, ...combinedEdges] }));
    }
    setOutput(texts.join('\n\n'));
    setView('run');
  };

  const handleKeyDown = (e) => {
    if (!cyRef.current) return;
    const nodes = cyRef.current.nodes().filter((n) => !n.isParent());
    if (nodes.length === 0) return;
    let index = focusedNodeIndex;
    if (['ArrowRight', 'ArrowDown', 'Tab'].includes(e.key)) {
      e.preventDefault();
      index = (focusedNodeIndex + 1) % nodes.length;
    } else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      index = (focusedNodeIndex - 1 + nodes.length) % nodes.length;
    } else {
      return;
    }
    nodes.unselect();
    const node = nodes[index];
    node.select();
    setFocusedNodeIndex(index);
    setAriaMessage(`Selected node ${node.data('label')}`);
  };

  const addWorkspace = () => {
    let nextIndex = 0;
    setStoredWorkspaces((stored) => {
      const runtime = deserializeWorkspaces(stored);
      nextIndex = runtime.length;
      runtime.push(createWorkspace(nextIndex));
      return serializeWorkspaces(runtime);
    });
    setActiveWs(nextIndex);
  };

  const resetSession = () => {
    if (!window.confirm('Reset Recon-ng session? This clears saved workspaces and results.')) return;
    clearStoredWorkspaces();
    clearActiveWs();
    setOutput('');
  };

  const exportJSON = () => {
    const data = {};
    Object.entries(currentWorkspace.entities).forEach(([type, set]) => {
      data[type] = Array.from(set);
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reconng-entities.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    let csv = 'type,label\n';
    Object.entries(currentWorkspace.entities).forEach(([type, set]) => {
      Array.from(set).forEach((label) => {
        csv += `${type},${label}\n`;
      });
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reconng-entities.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`${lab.lab} flex h-full w-full min-w-0 flex-col overflow-auto bg-gray-900 p-3 text-white [overflow-wrap:anywhere] [&>*]:shrink-0 [&_button]:min-h-11 [&_button]:rounded [&_button]:focus-visible:ring-2 [&_input]:max-w-full`}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {workspaces.map((ws, i) => (
          <button
            key={ws.name}
            type="button"
            aria-pressed={i === safeActiveWs}
            onClick={() => setActiveWs(i)}
            className={tabStyle(i === safeActiveWs)}
          >
            {ws.name}
          </button>
        ))}
        <button type="button" onClick={addWorkspace} aria-label="Add workspace" className="min-w-11 bg-green-700 px-2 py-1">
          +
        </button>
        <button
          type="button"
          onClick={resetSession}
          className="px-2 py-1 bg-red-700 hover:bg-red-600"
        >
          Reset Session
        </button>
      </div>
      <div className="mb-3 flex flex-wrap gap-2 border-b border-slate-700 pb-3 [&_button]:grow">
        <button
          type="button"
          aria-pressed={view === 'run'}
          onClick={() => setView('run')}
          className={tabStyle(view === 'run')}
        >
          Run
        </button>
        <button
          type="button"
          aria-pressed={view === 'builder'}
          onClick={() => setView('builder')}
          className={tabStyle(view === 'builder')}
        >
          Builder
        </button>
        <button
          type="button"
          aria-pressed={view === 'reports'}
          onClick={() => setView('reports')}
          className={tabStyle(view === 'reports')}
        >
          Reports
        </button>
        <button
          type="button"
          aria-pressed={view === 'settings'}
          onClick={() => setView('settings')}
          className={tabStyle(view === 'settings')}
        >
          Settings
        </button>
        <button
          type="button"
          aria-pressed={view === 'marketplace'}
          onClick={() => setView('marketplace')}
          className={tabStyle(view === 'marketplace')}
        >
          Marketplace
        </button>
      </div>
      {view === 'run' && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <select
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              aria-label="Recon-ng module"
              className="min-h-11 min-w-0 grow basis-40 rounded border border-slate-600 bg-gray-800 px-2 py-1"
            >
              {allModules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Target"
              className="min-h-11 min-w-0 grow basis-32 rounded border border-slate-600 bg-gray-800 px-2 py-1 placeholder:text-slate-300"
              aria-label="Recon-ng target"
            />
            <span className="whitespace-nowrap rounded border border-emerald-400/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-200">
              Offline demo data
            </span>
            <button
              type="button"
              onClick={runModule}
              className="grow basis-20 rounded bg-blue-600 px-3 py-1 font-semibold hover:bg-blue-500"
            >
              Run
            </button>
          </div>
          <pre className="mb-2 min-h-32 flex-1 overflow-auto whitespace-pre-wrap rounded bg-black p-2">{output}</pre>
          <GraphText workspace={currentWorkspace} />
          {currentWorkspace.graph.length > 0 && (
            <div
              className="bg-black p-2 mb-2"
              style={{ height: '300px' }}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              role="application"
              aria-label="Graph visualization"
            >
              <CytoscapeComponent
                elements={currentWorkspace.graph}
                stylesheet={stylesheet}
                style={{ width: '100%', height: '100%' }}
                cy={(cy) => {
                  cyRef.current = cy;
                }}
              />
            </div>
          )}
          {Object.entries(currentWorkspace.entities).map(([type, set]) => (
            <div key={type} className="mb-2">
              <h3 className={`font-bold ${type === 'ip' ? 'uppercase' : 'capitalize'}`}>{type}</h3>
              <table className="w-full table-fixed text-sm">
                <tbody>
                  {Array.from(set).map((label) => (
                    <tr key={label}>
                      <td>{label}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {currentWorkspace.graph.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={exportCSV} className="bg-gray-800 px-2 py-1">
                Export CSV
              </button>
              <button type="button" onClick={exportJSON} className="bg-gray-800 px-2 py-1">
                Export JSON
              </button>
            </div>
          )}
          <div role="status" aria-live="polite" className="sr-only">
            {ariaMessage}
          </div>
        </>
      )}
      {view === 'builder' && chainData && (
        <>
          <button
            type="button"
            onClick={runChain}
            className="mb-2 bg-blue-600 hover:bg-blue-500 px-3 py-1 rounded"
          >
            Run Chain
          </button>
          <div className="bg-black p-2" style={{ height: '300px' }}>
            <CytoscapeComponent
              elements={[...chainData.chain.nodes, ...chainData.chain.edges]}
              stylesheet={stylesheet}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </>
      )}
      {view === 'reports' && <ReportTemplates />}
      {view === 'settings' && (
        <div className="min-h-40 flex-1 overflow-auto">
          {allModules.map((m) => (
            <div key={m} className="mb-2">
              <label className="block mb-1">{`${m} API Key`}</label>
              <div className="flex">
                <input
                  type={showApiKeys[m] ? 'text' : 'password'}
                  value={apiKeys[m] || ''}
                  onChange={(e) => setApiKeys({ ...apiKeys, [m]: e.target.value })}
                  className="min-h-11 min-w-0 grow basis-32 rounded border border-slate-600 bg-gray-800 px-2 py-1 placeholder:text-slate-300"
                  placeholder={`${m} API Key`}
                  aria-label={`${m} API key`}
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowApiKeys({ ...showApiKeys, [m]: !showApiKeys[m] })
                  }
                  className="ml-2 px-2 py-1 bg-gray-700"
                >
                  {showApiKeys[m] ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {view === 'marketplace' && (
        <ul className="list-disc pl-5">
          {marketplace.map((m) => (
            <li key={m} className="mb-2">
              <div className="flex flex-wrap items-center gap-2">
                <span>{m}</span>
                <input
                  type="text"
                  value={tagInputs[m] || ''}
                  onChange={(e) =>
                    setTagInputs({ ...tagInputs, [m]: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && tagInputs[m]) {
                      const tag = tagInputs[m].trim();
                      if (tag) {
                        setScriptTags({
                          ...scriptTags,
                          [m]: [...(scriptTags[m] || []), tag],
                        });
                      }
                      setTagInputs({ ...tagInputs, [m]: '' });
                    }
                  }}
                  placeholder={`Tag ${m}`}
                  className="bg-gray-800 px-1 py-0.5 text-xs"
                  aria-label={`Tag ${m}`}
                />
              </div>
              {(scriptTags[m] || []).length > 0 && (
                <div className="mt-1 flex gap-1 flex-wrap">
                  {scriptTags[m].map((t) => (
                    <span key={t} className="bg-gray-700 px-1 text-xs">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ReconNG;

export const displayReconNG = () => <ReconNG />;
