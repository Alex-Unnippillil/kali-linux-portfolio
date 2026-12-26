import React, { useEffect, useRef, useState } from 'react';

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NUMS = '0123456789';
const SYMBOLS = '!@#$%^&*()_+~`|}{[]:;?><,./-=';

interface PasswordGeneratorProps {
  getDailySeed?: () => Promise<string>;
}

const PRESETS = [
  {
    label: 'High security',
    config: {
      length: 20,
      useLower: true,
      useUpper: true,
      useNumbers: true,
      useSymbols: true,
    },
  },
  {
    label: 'Memorable',
    config: {
      length: 8,
      useLower: true,
      useUpper: false,
      useNumbers: false,
      useSymbols: false,
    },
  },
];

const MIN_LENGTH = 4;
const MAX_LENGTH = 64;

const PasswordGenerator: React.FC<PasswordGeneratorProps> = ({ getDailySeed }) => {
  void getDailySeed;
  const [length, setLength] = useState(12);
  const [manualLength, setManualLength] = useState('12');
  const validLength = /^\d+$/.test(manualLength) && Number(manualLength) >= MIN_LENGTH && Number(manualLength) <= MAX_LENGTH;
  const [useLower, setUseLower] = useState(true);
  const [useUpper, setUseUpper] = useState(true);
  const [useNumbers, setUseNumbers] = useState(true);
  const [useSymbols, setUseSymbols] = useState(false);
  const [password, setPassword] = useState('');
  const [masked, setMasked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  const [error, setError] = useState('');
  const generation = useRef(0);

  const clearOutput = () => {
    generation.current += 1;
    setCopied(false);
    setPassword('');
    setError('');
  };

  const clearPresetSelection = () => {
    clearOutput();
    setSelectedPreset(null);
  };

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  const applyPreset = (presetLabel: string) => {
    const preset = PRESETS.find((item) => item.label === presetLabel);
    if (!preset) return;
    clearOutput();
    const { config } = preset;
    setLength(config.length);
    setManualLength(String(config.length));
    setUseLower(config.useLower);
    setUseUpper(config.useUpper);
    setUseNumbers(config.useNumbers);
    setUseSymbols(config.useSymbols);
    setSelectedPreset(preset.label);
  };

  const generatePassword = () => {
    let chars = '';
    if (useLower) chars += LOWER;
    if (useUpper) chars += UPPER;
    if (useNumbers) chars += NUMS;
    if (useSymbols) chars += SYMBOLS;
    clearOutput();
    if (!chars || !validLength) return;
    try {
      // Reject the incomplete final group of byte values to keep all pool
      // characters equally likely, including for non-power-of-two pool sizes.
      const bytes = new Uint8Array(128);
      const limit = 256 - (256 % chars.length);
      let pwd = '';
      while (pwd.length < length) {
        globalThis.crypto.getRandomValues(bytes);
        for (const byte of bytes) {
          if (byte < limit) pwd += chars[byte % chars.length];
          if (pwd.length === length) break;
        }
      }
      setPassword(pwd);
    } catch {
      setError('Secure randomness is unavailable in this browser.');
    }
  };

  const copyToClipboard = async () => {
    if (!password) return;
    const current = generation.current;
    setCopied(false);
    setError('');
    try {
      await navigator.clipboard.writeText(password);
      if (current === generation.current) setCopied(true);
    } catch {
      if (current === generation.current) setError('Could not copy automatically. Select the password and copy it manually.');
    }
  };

  const poolSize =
    (useLower ? LOWER.length : 0) +
    (useUpper ? UPPER.length : 0) +
    (useNumbers ? NUMS.length : 0) +
    (useSymbols ? SYMBOLS.length : 0);

  const entropy = poolSize && validLength ? length * Math.log2(poolSize) : 0;

  const strengthInfo = () => {
    if (!entropy)
      return {
        label: 'None',
        barClass: 'bg-[color:var(--kali-border)]',
        badgeClass:
          'border border-[color:var(--kali-border)] bg-[color:color-mix(in_srgb,var(--kali-border)_18%,transparent)] text-[color:color-mix(in_srgb,var(--kali-border)_88%,white)]',
      };
    if (entropy < 40)
      return {
        label: 'Weak',
        barClass: 'bg-[color:var(--color-severity-critical)]',
        badgeClass:
          'border border-[color:color-mix(in_srgb,var(--color-severity-critical)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--color-severity-critical)_16%,transparent)] text-[color:var(--color-severity-critical)]',
      };
    if (entropy < 80)
      return {
        label: 'Medium',
        barClass: 'bg-[color:var(--color-severity-medium)]',
        badgeClass:
          'border border-[color:color-mix(in_srgb,var(--color-severity-medium)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--color-severity-medium)_16%,transparent)] text-[color:var(--color-severity-medium)]',
      };
    return {
      label: 'Strong',
      barClass: 'bg-[color:var(--color-severity-low)]',
      badgeClass:
        'border border-[color:color-mix(in_srgb,var(--color-severity-low)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--color-severity-low)_16%,transparent)] text-[color:var(--color-severity-low)]',
    };
  };

  const { label, barClass, badgeClass } = strengthInfo();
  const width = `${entropy ? Math.min(entropy, 128) / 128 * 100 : 0}%`;

  const handleLengthChange = (value: string) => {
    setManualLength(value);
    if (/^\d+$/.test(value) && Number(value) >= MIN_LENGTH && Number(value) <= MAX_LENGTH) setLength(Number(value));
    clearPresetSelection();
  };

  const toggleLabelClasses = (active: boolean) =>
    `flex items-center gap-3 rounded-full border px-3 py-2 text-sm font-medium transition focus-within:ring-2 focus-within:ring-[color:var(--kali-control)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--kali-panel)] ${
      active
        ? 'border-[color:color-mix(in_srgb,var(--kali-control)_55%,transparent)] bg-[color:color-mix(in_srgb,var(--kali-control)_22%,transparent)] text-[color:var(--kali-control)] shadow-[0_12px_30px_-18px_color-mix(in_srgb,var(--kali-control)_65%,transparent)]'
        : 'border-[color:var(--kali-border)] bg-[color:var(--kali-control-surface)] text-white/80 hover:bg-[color:color-mix(in_srgb,var(--kali-control-surface)_88%,var(--kali-control))]'
    }`;

  const lengthLabelId = 'password-length-label';

  return (
    <div className="flex h-full w-full flex-col space-y-4 overflow-auto bg-[var(--kali-panel)] p-4 text-white">
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs uppercase tracking-wide text-gray-400">
          <span id={lengthLabelId}>Password length</span>
          <span className="font-mono text-lg text-sky-200">{validLength ? length : '–'}</span>
        </div>
        <input
          id="password-length-slider"
          type="range"
          min={MIN_LENGTH}
          max={MAX_LENGTH}
          value={length}
          onChange={(e) => handleLengthChange(e.target.value)}
          className="w-full rounded-full bg-[color:var(--kali-control-surface)] accent-[color:var(--kali-control)]"
          aria-labelledby={lengthLabelId}
        />
        <div className="flex items-center gap-3">
          <label id="manual-length-label" htmlFor="length" className="text-sm text-gray-300">
            Manual entry
          </label>
          <input
            id="length"
            type="number"
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            value={manualLength}
            aria-invalid={!validLength}
            onChange={(e) => handleLengthChange(e.target.value)}
            className="w-20 rounded border border-[color:var(--kali-border)] bg-[color:var(--kali-control-surface)] px-2 py-1 text-white focus:border-[color:var(--kali-control)] focus:outline-none focus:ring-2 focus:ring-[color:var(--kali-control)]"
            aria-labelledby="manual-length-label"
          />
          <span className="text-xs text-slate-300">4–64</span>
        </div>
        {!validLength && <p role="alert" className="text-sm text-amber-200">Enter a whole number from 4 to 64.</p>}
      </div>
      <div className="flex flex-wrap gap-3">
        {PRESETS.map((preset) => {
          const isActive = selectedPreset === preset.label;
          return (
            <button
              key={preset.label}
              aria-pressed={isActive}
              type="button"
              onClick={() => applyPreset(preset.label)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold uppercase tracking-wide transition focus-visible:ring-2 focus-visible:ring-[color:var(--kali-control)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-panel)] ${
                isActive
                  ? 'border-[color:color-mix(in_srgb,var(--kali-control)_55%,transparent)] bg-[color:var(--kali-control)] text-[color:var(--color-inverse)] shadow-[0_12px_30px_-18px_color-mix(in_srgb,var(--kali-control)_65%,transparent)]'
                  : 'border-[color:var(--kali-border)] bg-[color:var(--kali-control-surface)] text-white/80 hover:bg-[color:color-mix(in_srgb,var(--kali-control-surface)_88%,var(--kali-control))]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className={toggleLabelClasses(useLower)} htmlFor="toggle-lowercase">
          <input
            id="toggle-lowercase"
            type="checkbox"
            checked={useLower}
            onChange={(e) => {
              clearPresetSelection();
              setUseLower(e.target.checked);
            }}
            className="h-4 w-4 rounded border-[color:var(--kali-border)] bg-[color:var(--kali-panel)] text-[color:var(--kali-control)] focus:ring-[color:var(--kali-control)]"
            aria-label="Include lowercase characters"
          />
          <span>Lowercase</span>
        </label>
        <label className={toggleLabelClasses(useUpper)} htmlFor="toggle-uppercase">
          <input
            id="toggle-uppercase"
            type="checkbox"
            checked={useUpper}
            onChange={(e) => {
              clearPresetSelection();
              setUseUpper(e.target.checked);
            }}
            className="h-4 w-4 rounded border-[color:var(--kali-border)] bg-[color:var(--kali-panel)] text-[color:var(--kali-control)] focus:ring-[color:var(--kali-control)]"
            aria-label="Include uppercase characters"
          />
          <span>Uppercase</span>
        </label>
        <label className={toggleLabelClasses(useNumbers)} htmlFor="toggle-numbers">
          <input
            id="toggle-numbers"
            type="checkbox"
            checked={useNumbers}
            onChange={(e) => {
              clearPresetSelection();
              setUseNumbers(e.target.checked);
            }}
            className="h-4 w-4 rounded border-[color:var(--kali-border)] bg-[color:var(--kali-panel)] text-[color:var(--kali-control)] focus:ring-[color:var(--kali-control)]"
            aria-label="Include numbers"
          />
          <span>Numbers</span>
        </label>
        <label className={toggleLabelClasses(useSymbols)} htmlFor="toggle-symbols">
          <input
            id="toggle-symbols"
            type="checkbox"
            checked={useSymbols}
            onChange={(e) => {
              clearPresetSelection();
              setUseSymbols(e.target.checked);
            }}
            className="h-4 w-4 rounded border-[color:var(--kali-border)] bg-[color:var(--kali-panel)] text-[color:var(--kali-control)] focus:ring-[color:var(--kali-control)]"
            aria-label="Include symbols"
          />
          <span>Symbols</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 p-2">
        <input
          data-testid="password-display"
          type={masked ? "password" : "text"}
          readOnly
          placeholder="Generate a password"
          autoComplete="off"
          onFocus={(event) => event.currentTarget.select()}
          style={{ minWidth: 0, flexBasis: '12rem' }}
          value={password}
          className="flex-1 rounded border border-[color:var(--kali-border)] bg-[color:var(--kali-control-surface)] px-3 py-2 font-mono text-lg leading-[1.2] text-green-100 placeholder:text-gray-500 focus:border-[color:var(--kali-control)] focus:outline-none focus:ring-2 focus:ring-[color:var(--kali-control)]"
          aria-label="Generated password"
        />
        <button type="button" disabled={!password} onClick={() => setMasked((value) => !value)}
          className="min-h-11 rounded border border-[color:var(--kali-border)] px-4 text-sm font-semibold disabled:opacity-50">
          {masked ? 'Show password' : 'Hide password'}
        </button>
        <button
          type="button"
          onClick={copyToClipboard}
          disabled={!password}
          className="w-full rounded bg-[color:var(--kali-control)] px-4 py-2 text-center text-sm font-semibold uppercase tracking-wide text-[color:var(--color-inverse)] shadow-[0_18px_35px_-22px_color-mix(in_srgb,var(--kali-control)_75%,transparent)] transition hover:bg-[color:color-mix(in_srgb,var(--kali-control)_88%,black)] focus-visible:ring-2 focus-visible:ring-[color:var(--kali-control)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-panel)] sm:w-auto"
        >
          Copy
        </button>
      </div>
      {!poolSize && <p role="alert">Select at least one character set.</p>}
      {error && <p role="alert">{error}</p>}
      {copied && <div role="status" className="text-sm font-medium text-[color:var(--color-success)]">Copied!</div>}
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--kali-control-surface)]">
            <div className={`h-full ${barClass}`} style={{ width }} />
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${badgeClass}`}>
            {label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
          <span className="font-mono text-base text-white">
            {`Entropy: ${entropy.toFixed(1)} bits (${label})`}
          </span>

          <span
            className="text-xs text-blue-300"
            role="img"
            aria-label="Entropy information"
            title="Estimated from the length and the size of the selected character pool. A single password may omit some character types."
          >
            ⓘ
          </span>
        </div>
      </div>
      <div className="mt-auto">
        <button
          type="button"
          onClick={generatePassword}
          disabled={!poolSize || !validLength}
          className="w-full rounded bg-[color:var(--color-success)] px-4 py-2 text-sm font-semibold uppercase tracking-wide text-[color:var(--color-inverse)] shadow-[0_18px_35px_-22px_color-mix(in_srgb,var(--color-success)_75%,transparent)] transition hover:bg-[color:color-mix(in_srgb,var(--color-success)_88%,black)] focus-visible:ring-2 focus-visible:ring-[color:var(--color-success)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kali-panel)]"
        >
          Generate
        </button>
      </div>
    </div>
  );
};

export default PasswordGenerator;
