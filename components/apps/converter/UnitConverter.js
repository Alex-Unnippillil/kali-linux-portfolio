import React, { useState } from 'react';
import { categories, getDefaultPrecision, getUnitDefinition, listUnits } from './units';
import useConversion from './useConversion';
import usePersistentState from '../../../hooks/usePersistentState';

const validFavorites = (value) => Array.isArray(value) && value.every((fav) =>
  fav && listUnits(fav.category).includes(fav.fromUnit) && listUnits(fav.category).includes(fav.toUnit));

const UnitConverter = () => {
  const [category, setCategory] = useState(categories[0].value);
  const [fromUnit, setFromUnit] = useState('meter');
  const [toUnit, setToUnit] = useState('kilometer');
  const [precision, setPrecision] = useState(() => getDefaultPrecision(category, toUnit));
  const [sigFig, setSigFig] = useState(false);
  const [favorites, setFavorites] = usePersistentState('unit-favorites', [], validFavorites);
  const units = listUnits(category);
  const {
    leftVal, rightVal, error, format, handleLeftChange, handleRightChange, swapSource, reset,
  } = useConversion(category, fromUnit, toUnit, precision, sigFig);

  const changePair = (nextCategory, from, to) => {
    const [first, second] = listUnits(nextCategory);
    if (nextCategory !== category) reset();
    setCategory(nextCategory);
    setFromUnit(from ?? first);
    setToUnit(to ?? second);
    setPrecision(getDefaultPrecision(nextCategory, to ?? second));
  };

  const swapUnits = () => {
    changePair(category, toUnit, fromUnit);
    swapSource();
  };

  const addFavorite = () => {
    const fav = { category, fromUnit, toUnit };
    setFavorites((prev) => {
      const exists = prev.some(
        (f) => f.category === category && f.fromUnit === fromUnit && f.toUnit === toUnit,
      );
      return exists ? prev : [...prev, fav];
    });
  };

  const removeFavorite = (idx) => {
    setFavorites((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="bg-gray-700 text-white p-4 rounded flex flex-col gap-2">
      <h2 className="text-xl mb-2">Unit Converter</h2>
      <label className="flex flex-col">
        Category
        <select
          className="min-w-0 w-full bg-white text-black p-1 rounded"
          value={category}
          onChange={(e) => changePair(e.target.value)}
        >
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 mt-2 items-center">
        <div className="flex flex-col">
          <label className="flex flex-col">
            Value
            <input
              className="min-w-0 w-full bg-white text-black p-1 rounded"
              type="number"
              value={leftVal}
              onChange={handleLeftChange}
              aria-label={`Value in ${fromUnit}`}
            />
          </label>
          <label className="flex flex-col mt-2">
            From
            <select
              className="min-w-0 w-full bg-white text-black p-1 rounded"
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
        <div className="flex justify-center">
          <button
            onClick={swapUnits}
            aria-label="Swap units"
            className="bg-gray-600 px-2 py-1 rounded"
          >
            ⇄
          </button>
        </div>
        <div className="flex flex-col">
          <label className="flex flex-col">
            Value
            <input
              className="min-w-0 w-full bg-white text-black p-1 rounded"
              type="number"
              value={rightVal}
              onChange={handleRightChange}
              aria-label={`Value in ${toUnit}`}
            />
          </label>
          <label className="flex flex-col mt-2">
            To
            <select
              className="min-w-0 w-full bg-white text-black p-1 rounded"
              value={toUnit}
              onChange={(e) => changePair(category, fromUnit, e.target.value)}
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
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <label className="flex items-center gap-1">
          Precision: {precision}
          <input
            type="range"
            min={sigFig ? 1 : 0}
            max={10}
            value={precision}
            onChange={(e) => setPrecision(parseInt(e.target.value))}
            aria-label="Precision"
          />
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={sigFig}
            onChange={(e) => {
              setSigFig(e.target.checked);
              if (e.target.checked && precision === 0) setPrecision(1);
            }}
            aria-label="Use significant figures"
          />
          Sig figs
        </label>
        <button
          onClick={addFavorite}
          aria-label="Add favorite"
          className="bg-gray-600 px-2 py-1 rounded ml-auto"
        >
          ☆
        </button>
      </div>
      {category === 'currency' && <p className="text-xs">Sample rates for offline conversions.</p>}
      {error && (
        <div className="text-red-400" role="alert">
          {error}
        </div>
      )}
      <div data-testid="unit-result" className="mt-2">
        {leftVal && rightVal && `${format(leftVal, fromUnit)} = ${format(rightVal, toUnit)}`}
      </div>
      <div className="sr-only" aria-live="polite">
        {leftVal && rightVal && `${format(leftVal, fromUnit)} equals ${format(rightVal, toUnit)}`}
      </div>
      <div className="mt-4">
        <h3 className="text-lg">Favorites</h3>
        {favorites.length === 0 && <div className="text-sm">No favorites</div>}
        <ul className="flex flex-col gap-1 mt-1">
          {favorites.map((fav, idx) => (
            <li key={`${fav.category}-${fav.fromUnit}-${fav.toUnit}-${idx}`} className="flex items-center gap-2 bg-gray-600 p-1 rounded">
              <button
                className="flex-grow text-left"
                onClick={() => changePair(fav.category, fav.fromUnit, fav.toUnit)}
              >
                {fav.category}: {fav.fromUnit} → {fav.toUnit}
              </button>
              <button
                onClick={() => removeFavorite(idx)}
                aria-label="Remove favorite"
                className="text-red-300 px-1"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default UnitConverter;

