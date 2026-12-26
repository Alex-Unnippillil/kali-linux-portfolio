import lab from './Simulation.module.css';
import React, { useEffect, useMemo, useState } from 'react';
import fixturesCapture from './kismet/sampleCapture.json';
import fixturesClients from './kismet/sampleClients.json';
import ouiVendors from './kismet/oui.json';

// Helper to convert bytes to MAC address string
const macToString = (bytes) =>
  Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(':');

// Parse a single 802.11 management frame (beacon/probe response)
const parseMgmtFrame = (frame) => {
  const bssid = macToString(frame.slice(16, 22));
  let ssid = '';
  let channel;

  // Skip header (24 bytes) + fixed params (12 bytes)
  let off = 36;
  while (off + 2 <= frame.length) {
    const tag = frame[off];
    const len = frame[off + 1];
    const data = frame.slice(off + 2, off + 2 + len);
    if (tag === 0) {
      ssid = new TextDecoder().decode(data);
    } else if (tag === 3 && data.length) {
      channel = data[0];
    }
    off += 2 + len;
  }

  return { ssid, bssid, channel };
};

// Parse packets from a pcap ArrayBuffer
const parsePcap = (arrayBuffer, onNetwork) => {
  const dv = new DataView(arrayBuffer);
  const packets = [];
  let offset = 24; // global header
  while (offset + 16 <= dv.byteLength) {
    const tsSec = dv.getUint32(offset, true);
    const tsUsec = dv.getUint32(offset + 4, true);
    const inclLen = dv.getUint32(offset + 8, true);
    offset += 16;
    const data = new Uint8Array(arrayBuffer, offset, inclLen);
    packets.push({ tsSec, tsUsec, data });
    offset += inclLen;
  }

  const networks = {};
  const channelCounts = {};
  const timeCounts = {};
  const startTime = packets[0]?.tsSec || 0;

  for (const pkt of packets) {
    if (pkt.data.length < 4) continue;
    const rtLen = pkt.data[2] | (pkt.data[3] << 8);
    if (pkt.data.length < rtLen + 24) continue;
    const frame = pkt.data.subarray(rtLen);
    const fc = frame[0] | (frame[1] << 8);
    const type = (fc >> 2) & 0x3;
    const subtype = (fc >> 4) & 0xf;
    // Only management beacons/probe responses
    if (type !== 0 || (subtype !== 8 && subtype !== 5)) continue;

    const info = parseMgmtFrame(frame);
    const key = info.bssid || info.ssid;
    if (!networks[key]) {
      networks[key] = { ...info, frames: 0 };
      onNetwork?.({
        ssid: info.ssid,
        bssid: info.bssid,
        discoveredAt: pkt.tsSec * 1000 + Math.floor(pkt.tsUsec / 1000),
      });
    }
    networks[key].frames += 1;
    if (info.channel != null) {
      channelCounts[info.channel] = (channelCounts[info.channel] || 0) + 1;
    }
    const t = pkt.tsSec - startTime;
    timeCounts[t] = (timeCounts[t] || 0) + 1;
  }

  return {
    networks: Object.values(networks),
    channelCounts,
    timeCounts,
  };
};

const frameTotal = (counts) => Object.values(counts).reduce((sum, count) => sum + count, 0);

const ChartValues = ({ name, data }) => (
  <details className="mt-2 text-sm">
    <summary tabIndex={0} className="cursor-pointer rounded py-1 font-semibold">
      {name} data · {frameTotal(data)} frames
    </summary>
    <table className="w-full text-left tabular-nums" aria-label={name + ' data'}>
      <thead><tr><th scope="col">{name}</th><th scope="col" className="text-right">Frames</th></tr></thead>
      <tbody>
        {Object.entries(data).map(([key, count]) => (
          <tr key={key}>
            <th scope="row" className="font-normal">{key}</th>
            <td className="text-right">{count}</td>
          </tr>
        ))}
        {!Object.keys(data).length && <tr><td colSpan={2}>No matching frames.</td></tr>}
      </tbody>
    </table>
  </details>
);

const ChannelChart = ({ data }) => {
  const channels = Object.keys(data)
    .map(Number)
    .sort((a, b) => a - b);
  const max = Math.max(1, ...channels.map((c) => data[c]));
  return (
    <div
      className="flex h-40 items-end space-x-1 text-[color:var(--kali-text-muted)]"
      role="img"
      aria-label={`Channel chart · ${frameTotal(data)} frames`}
    >
      {channels.map((c) => (
        <div key={c} className="flex h-full flex-col items-center justify-end">
          <div
            className="w-4 rounded-sm bg-[var(--color-accent)]"
            style={{ height: `${(data[c] / max) * 100}%` }}
          />
          <span className="mt-1 text-xs">{c}</span>
        </div>
      ))}
    </div>
  );
};

const TimeChart = ({ data }) => {
  const times = Object.keys(data)
    .map(Number)
    .sort((a, b) => a - b);
  const max = Math.max(1, ...times.map((t) => data[t]));
  const width = Math.max(200, times.length * 20);
  const height = 100;
  const points = times
    .map((t, i) => {
      const x = (i / Math.max(1, times.length - 1)) * width;
      const y = height - (data[t] / max) * height;
      return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      className="bg-[color:var(--color-dark)]"
      role="img"
      aria-label={`Time chart · ${frameTotal(data)} frames`}
    >
      {times.length === 1 && <circle cx={4} cy={4} r={4} fill="var(--color-accent)" />}
      <path d={points} stroke="var(--color-accent)" strokeWidth={2} fill="none" />
    </svg>
  );
};

const getVendor = (mac = '') => {
  const prefix = mac.slice(0, 8).toUpperCase();
  return ouiVendors[prefix] || 'Unknown vendor';
};

const aggregateFixtures = (capture, onNetwork) => {
  const map = {};
  const channelCounts = {};
  const timeCounts = {};
  const discoveredAt = Date.now();

  capture.forEach((entry, idx) => {
    const key = entry.bssid || `${entry.ssid}-${idx}`;
    if (!map[key]) {
      map[key] = {
        ssid: entry.ssid,
        bssid: entry.bssid || key,
        channel: entry.channel,
        frames: 0,
        signalSamples: [],
      };
      onNetwork?.({
        ssid: entry.ssid,
        bssid: entry.bssid || key,
        discoveredAt: discoveredAt + idx * 1000,
      });
    }
    map[key].frames += 1;
    if (typeof entry.signal === 'number') {
      map[key].signalSamples.push(entry.signal);
    }
    if (entry.channel != null) {
      channelCounts[entry.channel] = (channelCounts[entry.channel] || 0) + 1;
    }
    const bucket = Math.floor(idx / 2);
    timeCounts[bucket] = (timeCounts[bucket] || 0) + 1;
  });

  const networks = Object.values(map).map((net) => {
    const avgSignal = net.signalSamples.length
      ? Math.round(
          net.signalSamples.reduce((sum, value) => sum + value, 0) /
            net.signalSamples.length,
        )
      : undefined;
    return {
      ssid: net.ssid,
      bssid: net.bssid,
      channel: net.channel,
      frames: net.frames,
      vendor: getVendor(net.bssid),
      avgSignal,
    };
  });

  return { networks, channelCounts, timeCounts };
};

const annotateClients = (clients, networkLookup) =>
  clients.map((client) => {
    const vendor = getVendor(client.mac);
    const history = client.history.map((entry) => {
      const associated = networkLookup.get(entry.bssid);
      return {
        ...entry,
        channel: associated?.channel ?? null,
        vendor: associated?.vendor || getVendor(entry.bssid),
      };
    });
    return { ...client, vendor, history };
  });

const buildNetworkLookup = (nets) => {
  const map = new Map();
  nets.forEach((n) => {
    if (!map.has(n.bssid)) {
      map.set(n.bssid, n);
    }
  });
  return map;
};

const summarizeFixtures = (nets, counts) => {
  const totalNetworks = nets.length;
  const totalFrames = nets.reduce((sum, net) => sum + net.frames, 0);
  const busiestChannel = Object.keys(counts)
    .map(Number)
    .sort((a, b) => counts[b] - counts[a])[0];
  return {
    totalNetworks,
    totalFrames,
    busiestChannel,
  };
};

const KismetApp = ({ onNetworkDiscovered }) => {
  const [networks, setNetworks] = useState([]);
  const [networkSource, setNetworkSource] = useState('fixtures');
  const [channels, setChannels] = useState({});
  const [times, setTimes] = useState({});
  const [clients, setClients] = useState([]);
  const [channelFilter, setChannelFilter] = useState('all');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [labMode, setLabMode] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadLabMode = () => {
      try {
        const stored = localStorage.getItem('lab-mode');
        setLabMode(stored === 'true');
      } catch {
        setLabMode(false);
      }
    };
    loadLabMode();
  }, []);

  const applyDataset = (dataset, source = 'fixtures') => {
    const normalized = dataset.networks.map((net) => ({
      ...net,
      vendor: net.vendor || getVendor(net.bssid),
    }));
    setNetworks(normalized);
    setChannels(dataset.channelCounts);
    setTimes(dataset.timeCounts);
    setNetworkSource(source);
    const lookup = buildNetworkLookup(normalized);
    if (source === 'fixtures') {
      setClients(annotateClients(fixturesClients, lookup));
    } else {
      setClients([]);
    }
  };

  useEffect(() => {
    const dataset = aggregateFixtures(fixturesCapture, onNetworkDiscovered);
    applyDataset(dataset, 'fixtures');
  }, [onNetworkDiscovered]);

  const enableLabMode = () => {
    try {
      localStorage.setItem('lab-mode', 'true');
    } catch {
      /* ignore */
    }
    setLabMode(true);
  };

  const disableLabMode = () => {
    try {
      localStorage.removeItem('lab-mode');
    } catch {
      /* ignore */
    }
    setLabMode(false);
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    try {
      const { networks, channelCounts, timeCounts } = parsePcap(
        buffer,
        onNetworkDiscovered,
      );
      applyDataset({ networks, channelCounts, timeCounts }, 'upload');
      setChannelFilter('all');
      setDeviceFilter('all');
      setError('');
    } catch (err) {
      setError('Unable to parse capture file.');
    }
  };

  const resetToFixtures = () => {
    const dataset = aggregateFixtures(fixturesCapture, onNetworkDiscovered);
    applyDataset(dataset, 'fixtures');
    setChannelFilter('all');
    setDeviceFilter('all');
    setError('');
  };

  const filteredNetworks = useMemo(() => {
    if (channelFilter === 'all') return networks;
    const ch = Number(channelFilter);
    return networks.filter((net) => net.channel === ch);
  }, [networks, channelFilter]);

  const filteredClients = useMemo(() => {
    return clients.filter((client) => {
      const vendorOk = deviceFilter === 'all' || client.vendor === deviceFilter;
      const channelOk =
        channelFilter === 'all' ||
        client.history.some((entry) => entry.channel === Number(channelFilter));
      return vendorOk && channelOk;
    });
  }, [clients, deviceFilter, channelFilter]);

  // The sample vendors describe clients. Count each matching network's
  // frames once, keeping the original time buckets after filtering.
  const { chartChannels, chartTimes } = useMemo(() => {
    if (networkSource !== 'fixtures') return { chartChannels: channels, chartTimes: times };
    const linkedNetworks = new Set(filteredClients.flatMap(client => client.history.map(entry => entry.bssid)));
    const chartChannels = {};
    const chartTimes = {};
    fixturesCapture.forEach((entry, index) => {
      if (channelFilter !== 'all' && entry.channel !== Number(channelFilter)) return;
      if (deviceFilter !== 'all' && !linkedNetworks.has(entry.bssid)) return;
      const bucket = Math.floor(index / 2);
      chartChannels[entry.channel] = (chartChannels[entry.channel] || 0) + 1;
      chartTimes[bucket] = (chartTimes[bucket] || 0) + 1;
    });
    return { chartChannels, chartTimes };
  }, [networkSource, channels, times, channelFilter, deviceFilter, filteredClients]);

  const vendorOptions = useMemo(() => {
    const set = new Set(clients.map((client) => client.vendor));
    return Array.from(set).sort();
  }, [clients]);

  const fixtureSummary = useMemo(
    () => summarizeFixtures(networks, channels),
    [networks, channels],
  );

  return (
    <div className={`${lab.lab} ${lab.page} space-y-4`}>
      <div
        className="rounded-xl border border-kali-border/70 bg-[color:var(--kali-surface)] p-4 text-sm shadow-kali-panel"
        role="status"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className={lab.caption}>
              Lab Mode {labMode ? 'enabled' : 'off'}
            </p>
            <p className="text-xs text-[color:var(--kali-text-muted)]">
              {labMode
                ? 'All datasets stay local. Upload captures for guided review.'
                : 'Enable Lab Mode to explore the full simulator. Offline summary remains available.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={labMode ? disableLabMode : enableLabMode}
              className="rounded-lg bg-[color:var(--color-accent)] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--color-inverse)] shadow-sm transition hover:bg-[color:color-mix(in_srgb,var(--color-accent)_88%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
            >
              {labMode ? 'Disable Lab Mode' : 'Enable Lab Mode'}
            </button>
            <button
              type="button"
              onClick={resetToFixtures}
              className="rounded-lg border border-kali-border/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-kali-accent transition hover:bg-[color:color-mix(in_srgb,var(--color-accent)_12%,transparent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kali-focus"
            >
              Reload fixtures
            </button>
          </div>
        </div>
      </div>

      {!labMode && (
        <div className="rounded-xl border border-kali-border/70 bg-[color:var(--kali-surface)] p-4 text-xs shadow-kali-panel">
          <p className={lab.title}>
            Offline summary
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-200">
            <li>Access points discovered: {fixtureSummary.totalNetworks}</li>
            <li>Total beacon frames observed: {fixtureSummary.totalFrames}</li>
            <li>
              Busiest channel:{' '}
              {fixtureSummary.busiestChannel != null
                ? fixtureSummary.busiestChannel
                : 'n/a'}
            </li>
          </ul>
        </div>
      )}

      {labMode && (
        <>
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-kali-border/60 bg-[color:var(--color-surface-muted)] p-4">
            <label className="text-xs" htmlFor="channel-filter">
              <span className="mb-1 block text-[0.7rem] font-semibold uppercase tracking-wide">
                Channel filter
              </span>
              <select
                id="channel-filter"
                aria-label="Channel filter"
                className="w-36 rounded-lg border border-kali-border/60 bg-kali-dark p-1.5 text-xs text-[color:var(--kali-text)] shadow-sm focus:border-kali-accent focus:outline-none focus:ring-1 focus:ring-kali-accent/40"
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
              >
                <option value="all">All channels</option>
                {Object.keys(channels)
                  .map(Number)
                  .sort((a, b) => a - b)
                  .map((channel) => (
                    <option key={channel} value={channel}>
                      Channel {channel}
                    </option>
                  ))}
              </select>
            </label>

            {clients.length > 0 && (
              <label className="text-xs" htmlFor="device-filter">
                <span className="mb-1 block text-[0.7rem] font-semibold uppercase tracking-wide">
                  Device vendor
                </span>
                <select
                  id="device-filter"
                  aria-label="Device vendor filter"
                  className="w-44 rounded-lg border border-kali-border/60 bg-kali-dark p-1.5 text-xs text-[color:var(--kali-text)] shadow-sm focus:border-kali-accent focus:outline-none focus:ring-1 focus:ring-kali-accent/40"
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                >
                  <option value="all">All vendors</option>
                  {vendorOptions.map((vendor) => (
                    <option key={vendor} value={vendor}>
                      {vendor}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="text-xs" htmlFor="pcap-upload">
              <span className="mb-1 block text-[0.7rem] font-semibold uppercase tracking-wide">
                Upload capture
              </span>
              <input
                id="pcap-upload"
                type="file"
                accept=".pcap"
                onChange={handleFile}
                aria-label="pcap file"
                className="block max-w-[14rem] text-xs"
              />
            </label>

            <div className="text-[10px] uppercase tracking-wide text-[color:var(--kali-text-muted)]">
              Dataset source: {networkSource === 'fixtures' ? 'Demo fixtures' : 'Upload'}
            </div>
          </div>

          {error && (
            <div
              className="rounded-lg border border-[color:color-mix(in_srgb,var(--color-error)_65%,transparent)] bg-[color:color-mix(in_srgb,var(--color-error)_16%,var(--kali-surface))] p-3 text-xs font-semibold uppercase tracking-wide text-[color:color-mix(in_srgb,var(--color-error)_75%,var(--kali-text))] shadow ring-1 ring-[color:color-mix(in_srgb,var(--color-error)_45%,transparent)]"
              role="alert"
              aria-live="assertive"
            >
              {error}
            </div>
          )}

          <div className="grid gap-6 xl:grid-cols-12">
            <section className="space-y-4 xl:col-span-7">
              {filteredNetworks.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-kali-border/60 bg-[color:var(--kali-surface)] shadow-kali-panel">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm" aria-label="Networks">
                      <thead className="bg-kali-dark/80 text-xs uppercase tracking-wide text-[color:var(--kali-text-muted)]">
                        <tr className="text-left">
                          <th className="px-4 py-3">SSID</th>
                          <th className="px-4 py-3">BSSID</th>
                          <th className="px-4 py-3">Channel</th>
                          <th className="px-4 py-3">Vendor</th>
                          <th className="px-4 py-3">Frames</th>
                        </tr>
                      </thead>
                      <tbody className="text-[color:color-mix(in_srgb,var(--kali-text)_92%,transparent)]">
                        {filteredNetworks.map((n) => (
                          <tr key={n.bssid} className="odd:bg-[color:var(--color-surface-muted)]">
                            <td className="px-4 py-2">{n.ssid || '(hidden)'}</td>
                            <td className="px-4 py-2 font-mono text-xs">{n.bssid}</td>
                            <td className="px-4 py-2">{n.channel ?? '-'}</td>
                            <td className="px-4 py-2">{n.vendor}</td>
                            <td className="px-4 py-2">{n.frames}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-kali-border/60 bg-[color:var(--color-surface-muted)] p-4 text-xs text-[color:var(--kali-text-muted)]">
                  No networks match the selected filters.
                </div>
              )}

              {clients.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-kali-border/60 bg-[color:var(--kali-surface)] shadow-kali-panel">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs" aria-label="Client devices">
                      <thead className="bg-kali-dark/80 uppercase tracking-wide text-[color:var(--kali-text-muted)]">
                        <tr className="text-left">
                          <th className="px-4 py-3">MAC</th>
                          <th className="px-4 py-3">Vendor</th>
                          <th className="px-4 py-3">Known networks</th>
                        </tr>
                      </thead>
                      <tbody className="text-[color:color-mix(in_srgb,var(--kali-text)_92%,transparent)]">
                        {filteredClients.map((client) => (
                          <tr key={client.mac} className="odd:bg-[color:var(--color-surface-muted)]">
                            <td className="px-4 py-2 font-mono text-[0.7rem]">{client.mac}</td>
                            <td className="px-4 py-2">{client.vendor}</td>
                            <td className="px-4 py-2">
                              <ul className="list-disc space-y-1 pl-4 text-[0.75rem]">
                                {client.history.map((entry, idx) => (
                                  <li key={`${client.mac}-${idx}`}>
                                    {entry.ssid || '(hidden)'} – {entry.bssid}
                                    {entry.channel != null && (
                                      <span className="text-[color:var(--kali-text-muted)]"> (ch {entry.channel})</span>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>

            <aside className="space-y-4 xl:col-span-5">
              {networkSource === 'fixtures' && (
                <p role="status" className="text-sm">
                  {frameTotal(chartChannels)} sample frames · {deviceFilter === 'all'
                    ? 'All vendors'
                    : 'Networks in ' + deviceFilter + ' device history'}
                </p>
              )}
              <div className="rounded-xl border border-kali-border/60 bg-[color:var(--kali-surface)] p-4 shadow-kali-panel">
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-kali-accent">
                  Channel utilization
                </h3>
                <div className="overflow-x-auto pb-2">
                  <ChannelChart data={chartChannels} />
                  {networkSource === 'fixtures' && <ChartValues name="Channel" data={chartChannels} />}
                </div>
              </div>

              <div className="rounded-xl border border-kali-border/60 bg-[color:var(--kali-surface)] p-4 shadow-kali-panel">
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-kali-accent">
                  Frames over time
                </h3>
                <div className="overflow-x-auto pb-2">
                  <TimeChart data={chartTimes} />
                  {networkSource === 'fixtures' && <ChartValues name="Time bucket" data={chartTimes} />}
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
};

export default KismetApp;

