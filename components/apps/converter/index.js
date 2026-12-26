import React, { useEffect, useMemo, useRef } from 'react';
import UnitConverter from './UnitConverter';
import Base64Converter from './Base64Converter';
import HashConverter from './HashConverter';
import TemperatureConverter from './TemperatureConverter';
import usePersistentState from '../../../hooks/usePersistentState';

const tabs = [
  {
    id: 'unit',
    label: 'Unit',
    description: 'Convert distance, weight, digital storage and more.',
    component: <UnitConverter />,
  },
  {
    id: 'temperature',
    label: 'Temperature',
    description: 'Fast Celsius, Fahrenheit, and Kelvin conversion.',
    component: <TemperatureConverter />,
  },
  {
    id: 'base64',
    label: 'Base64',
    description: 'Encode and decode text safely in browser.',
    component: <Base64Converter />,
  },
  {
    id: 'hash',
    label: 'Hash',
    description: 'Generate deterministic checksum hashes.',
    component: <HashConverter />,
  },
];

const Converter = () => {
  const [tab, setTab] = usePersistentState('converter-tab', 'unit');
  const [search, setSearch] = usePersistentState('converter-tab-search', '', (value) => typeof value === 'string');
  const tabRefs = useRef({});

  const visibleTabs = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) {
      return tabs;
    }

    return tabs.filter((entry) => (
      entry.label.toLowerCase().includes(normalized)
      || entry.description.toLowerCase().includes(normalized)
    ));
  }, [search]);

  useEffect(() => {
    if (!visibleTabs.length) {
      return;
    }
    const tabStillVisible = visibleTabs.some((entry) => entry.id === tab);
    if (!tabStillVisible) {
      setTab(visibleTabs[0].id);
    }
  }, [tab, setTab, visibleTabs]);

  const activeTab = visibleTabs.find((entry) => entry.id === tab) || visibleTabs[0];

  const focusTabByOffset = (currentTabId, offset) => {
    const currentIndex = visibleTabs.findIndex((entry) => entry.id === currentTabId);
    if (currentIndex === -1) {
      return;
    }
    const nextIndex = (currentIndex + offset + visibleTabs.length) % visibleTabs.length;
    const nextTabId = visibleTabs[nextIndex].id;
    const nextTab = tabRefs.current[nextTabId];
    setTab(nextTabId);
    if (nextTab) {
      nextTab.focus();
    }
  };

  return (
    <div className="converter-container h-full w-full p-3 overflow-y-auto bg-slate-950 text-white">
      <label className="flex flex-col mb-4 gap-1">
        <span className="text-sm text-gray-300">Find conversion tool</span>
        <input
          type="search"
          className="rounded bg-gray-800 border border-gray-600 p-2"
          placeholder="Search by tool name or description"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search converter tools"
        />
      </label>
      <div className="flex flex-wrap mb-4 gap-2 border-b border-gray-600 pb-2" role="tablist" aria-label="Converter tools">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`converter-tab-${t.id}`}
            aria-controls={`converter-panel-${t.id}`}
            aria-selected={activeTab?.id === t.id}
            tabIndex={activeTab?.id === t.id ? 0 : -1}
            ref={(node) => {
              tabRefs.current[t.id] = node;
            }}
            className={`min-h-11 min-w-max flex-auto px-3 py-2 rounded-lg font-semibold transition-colors ${activeTab?.id === t.id ? 'bg-sky-300 text-slate-950' : 'bg-gray-700 hover:bg-gray-600'}`}
            onClick={() => setTab(t.id)}
            onKeyDown={(event) => {
              if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault();
                const target = event.key === 'Home' ? visibleTabs[0] : visibleTabs[visibleTabs.length - 1];
                setTab(target.id);
                tabRefs.current[target.id]?.focus();
                return;
              }
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                event.preventDefault();
                focusTabByOffset(t.id, 1);
              }

              if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                event.preventDefault();
                focusTabByOffset(t.id, -1);
              }
            }}
            title={t.description}
          >
            {t.label}
          </button>
        ))}
      </div>
      {activeTab ? (
        <>
          <p className="mb-3 text-sm text-gray-300">{activeTab.description}</p>
        </>
      ) : (
        <div className="rounded border border-gray-600 bg-gray-800 p-3 text-sm text-gray-300">
          No converter tool matched your search.
          <button type="button" onClick={() => setSearch('')} className="block rounded-lg p-2 font-semibold text-sky-200 hover:bg-white/10">Show all tools</button>
        </div>
      )}
      {tabs.map(tool => (
        <div key={tool.id} role="tabpanel" id={`converter-panel-${tool.id}`}
          aria-labelledby={`converter-tab-${tool.id}`} hidden={tool !== activeTab}>
          {tool.component}
        </div>
      ))}
      <style jsx>{`
        .converter-container {
          container-type: inline-size;
        }
      `}</style>
    </div>
  );
};

const displayConverter = () => <Converter />;

export default Converter;
export { displayConverter };
