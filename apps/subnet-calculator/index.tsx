'use client';

import { useMemo, useRef, useState } from 'react';
import { copyToClipboard } from '../../utils/clipboard';
import type { HostRange } from '../../modules/networking/subnet';
import { calculateSubnetInfo } from '../../modules/networking/subnet';

const formatHostRange = (range: HostRange) => {
  if (!range.firstHost || !range.lastHost) {
    return 'No usable host addresses';
  }
  if (range.firstHost === range.lastHost) {
    return range.firstHost;
  }
  return `${range.firstHost} – ${range.lastHost}`;
};

interface StatProps {
  label: string;
  value: string | number;
}

const Stat = ({ label, value }: StatProps) => (
  <div className="min-w-0 rounded-lg border border-[color:var(--kali-panel-border)] bg-kali-surface/80 p-4 shadow-inner shadow-black/20">
    <dt className="text-sm uppercase tracking-wide text-kali-text/70">{label}</dt>
    <dd className="mt-1 [overflow-wrap:anywhere] font-mono text-base text-kali-text">{value}</dd>
  </div>
);

const SubnetCalculator = () => {
  const [ipAddress, setIpAddress] = useState('192.168.1.10');
  const [cidrInput, setCidrInput] = useState('24');
  const [notice, setNotice] = useState('');
  const copyRequest = useRef(0);

  const result = useMemo(() => {
    const trimmedIp = ipAddress.trim();
    const trimmedCidr = cidrInput.trim();

    if (!trimmedIp) {
      return { error: 'An IPv4 address is required.' } as const;
    }

    if (!trimmedCidr) {
      return { error: 'A CIDR prefix between 0 and 32 is required.' } as const;
    }

    const cidr = Number(trimmedCidr);

    if (!/^\d+$/.test(trimmedCidr) || !Number.isInteger(cidr)) {
      return { error: 'CIDR prefix must be a whole number.' } as const;
    }

    try {
      const info = calculateSubnetInfo(trimmedIp, cidr);
      const totalAddresses = 2 ** (32 - info.cidr);
      return { data: { ...info, totalAddresses } } as const;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to calculate subnet information.';
      return { error: message } as const;
    }
  }, [ipAddress, cidrInput]);

  return (
    <div className="h-full w-full overflow-auto bg-kali-background text-kali-text">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold">Subnet Calculator</h1>
          <p className="text-sm text-kali-text/80">
            Enter an IPv4 address or paste a range such as 192.0.2.141/27.
          </p>
        </header>

        <form
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4 rounded-xl border border-[color:var(--kali-panel-border)] bg-kali-surface/80 p-4 shadow-kali-panel"
          onSubmit={(event) => event.preventDefault()}
          onChange={() => { copyRequest.current++; setNotice(''); }}
        >
          <label
            className="flex min-w-0 flex-col gap-2"
            htmlFor="subnet-calculator-ipv4-address"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-kali-text/70">IPv4 address</span>
            <input
              id="subnet-calculator-ipv4-address"
              className="min-w-0 rounded-md border border-[color:var(--kali-panel-border)] bg-kali-surface/70 px-3 py-2 font-mono text-kali-text placeholder:text-kali-text/50 focus:border-kali-focus focus:outline-none focus:ring-2 focus:ring-kali-focus"
              aria-label="IPv4 address"
              inputMode="text"
              placeholder="e.g. 10.0.0.42"
              value={ipAddress}
              onChange={({ target }) => {
                const range = target.value.trim().match(/^([\d.]+)\/(\d{1,2})$/);
                if (range) {
                  setIpAddress(range[1]);
                  setCidrInput(range[2]);
                } else setIpAddress(target.value);
              }}
            />
          </label>

          <label
            className="flex min-w-0 flex-col gap-2"
            htmlFor="subnet-calculator-cidr-prefix"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-kali-text/70">CIDR prefix</span>
            <input
              id="subnet-calculator-cidr-prefix"
              className="min-w-0 rounded-md border border-[color:var(--kali-panel-border)] bg-kali-surface/70 px-3 py-2 font-mono text-kali-text focus:border-kali-focus focus:outline-none focus:ring-2 focus:ring-kali-focus"
              aria-label="CIDR prefix"
              type="number"
              min={0}
              max={32}
              value={cidrInput}
              onChange={(event) => setCidrInput(event.target.value)}
            />
          </label>
        </form>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button type="button" disabled={!result.data} className="min-h-11 rounded-lg bg-sky-300 px-4 font-semibold text-slate-950 hover:bg-sky-200 disabled:opacity-50"
            onClick={async () => {
              if (!result.data) return;
              const id = ++copyRequest.current;
              const info = result.data;
              const summary = [
                `CIDR notation  ${ipAddress.trim()}/${info.cidr}`,
                `Network address  ${info.network}`,
                `Broadcast address  ${info.broadcast}`,
                `Usable host range  ${formatHostRange(info.hostRange)}`,
              ].join('\n');
              const copied = await copyToClipboard(summary);
              if (id === copyRequest.current) setNotice(copied ? 'Summary copied.' : 'Copy unavailable. Select the values below.');
            }}>Copy summary</button>
          <span role="status">{notice}</span>
        </div>

        {'error' in result ? (
          <div
            role="alert"
            className="rounded-lg border border-kali-severity-high/40 bg-kali-severity-high/15 px-4 py-3 text-sm text-kali-text"
          >
            {result.error}
          </div>
        ) : result.data ? (
          <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
            <div className="col-span-full space-y-2 rounded-xl border border-white/10 bg-slate-900 p-3">
              <div className="flex flex-wrap justify-between gap-2 text-sm font-medium">
                <span className="text-sky-300">{result.data.cidr} network bits</span>
                <span className="text-amber-200">{32 - result.data.cidr} host bits</span>
              </div>
              <div aria-hidden="true" className="flex gap-2">
                {[0, 1, 2, 3].map(octet => (
                  <div key={octet} className="flex flex-1 gap-px">
                    {Array.from({ length: 8 }, (_, bit) => (
                      <span key={bit} className={octet * 8 + bit < result.data.cidr
                        ? 'h-4 flex-1 rounded-sm bg-sky-400' : 'h-4 flex-1 rounded-sm bg-amber-300'} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="min-w-0 space-y-3">
              <h2 className="text-lg font-semibold text-kali-text">Address summary</h2>
              <dl className="grid gap-4">
                <Stat label="CIDR notation" value={`${ipAddress.trim()}/${result.data.cidr}`} />
                <Stat label="Network address" value={result.data.network} />
                <Stat label="Broadcast address" value={result.data.broadcast} />
                <Stat label="Subnet mask" value={result.data.subnetMask} />
                <Stat label="Wildcard mask" value={result.data.wildcardMask} />
              </dl>
            </div>

            <div className="min-w-0 space-y-3">
              <h2 className="text-lg font-semibold text-kali-text">Host availability</h2>
              <dl className="grid gap-4">
                <Stat label="Usable host range" value={formatHostRange(result.data.hostRange)} />
                <Stat label="Usable host count" value={result.data.usableHosts} />
                <Stat label="Total addresses" value={result.data.totalAddresses} />
              </dl>
            </div>

            <div className="space-y-4 col-span-full">
              <h2 className="text-lg font-semibold text-kali-text">Address intelligence</h2>
              <dl className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
                <Stat label="Address class" value={result.data.addressClass} />
                <Stat label="Address type" value={result.data.privateAddress ? 'Private RFC1918' : 'Public/other range'} />
                <Stat label="IPv4 (binary)" value={result.data.binaryIp} />
              </dl>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
};

export default SubnetCalculator;
