import React, { useState } from 'react';
import { getUnitDefinition, listUnits } from './units';
import useConversion from './useConversion';

const TemperatureConverter = () => {
  const category = 'temperature';
  const units = listUnits(category);
  const [fromUnit, setFromUnit] = useState(units[0]);
  const [toUnit, setToUnit] = useState(units[1]);
  const { leftVal, rightVal, error, format, handleLeftChange, handleRightChange, swapSource } =
    useConversion(category, fromUnit, toUnit);

  const swapUnits = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
    swapSource();
  };

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900 text-white p-3 flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-sky-200">Temperature Converter</h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-4 mt-2">
        <div className="flex flex-col">
          <label className="flex flex-col">
            Value
            <input
              className="min-w-0 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
              type="number"
              value={leftVal}
              onChange={handleLeftChange}
              aria-label={`Value in ${fromUnit}`}
            />
          </label>
          <label className="flex flex-col mt-2">
            From
            <select
              className="min-w-0 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value)}
            >
              {units.map((u) => {
                const symbol = getUnitDefinition(category, u)?.symbol || u;
                return (
                  <option key={u} value={u} aria-label={`${u} (${symbol})`}>
                    {u}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <div className="flex flex-col">
          <label className="flex flex-col">
            Value
            <input
              className="min-w-0 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
              type="number"
              value={rightVal}
              onChange={handleRightChange}
              aria-label={`Value in ${toUnit}`}
            />
          </label>
          <label className="flex flex-col mt-2">
            To
            <select
              className="min-w-0 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-2 text-slate-100"
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value)}
            >
              {units.map((u) => {
                const symbol = getUnitDefinition(category, u)?.symbol || u;
                return (
                  <option key={u} value={u} aria-label={`${u} (${symbol})`}>
                    {u}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
      </div>
      <div className="flex justify-center mt-2">
        <button
          onClick={swapUnits}
          aria-label="Swap units"
          className="rounded-lg bg-slate-700 px-3 py-2 font-medium hover:bg-slate-600"
        >
          Swap Units
        </button>
      </div>
      {error && <div className="text-red-400" role="alert">{error}</div>}
      <div data-testid="temp-result" className="mt-2 rounded-lg bg-sky-300/10 p-3 text-base font-semibold text-sky-100 empty:hidden [overflow-wrap:anywhere]">
        {leftVal && rightVal && `${format(leftVal, fromUnit)} = ${format(rightVal, toUnit)}`}
      </div>
      <div className="sr-only" aria-live="polite">
        {leftVal && rightVal && `${format(leftVal, fromUnit)} equals ${format(rightVal, toUnit)}`}
      </div>
    </div>
  );
};

export default TemperatureConverter;

