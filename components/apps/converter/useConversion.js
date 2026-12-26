import { useState } from 'react';
import { convertUnit, getDefaultPrecision, getUnitDefinition, isValueWithinRange } from './units';

// Derive the opposite field from the exact edited value. Feeding rounded results
// back through the inverse conversion changes what the user just typed.
export default function useConversion(category, fromUnit, toUnit, precision, significant = false) {
  const [input, setInput] = useState({ right: false, value: '' });
  const [source, target] = input.right ? [toUnit, fromUnit] : [fromUnit, toUnit];
  const amount = Number(input.value);
  let output = '';
  let error = '';

  if (input.value !== '') {
    if (!isValueWithinRange(category, source, amount)) {
      error = `Value out of range for ${source}`;
    } else {
      const result = convertUnit(category, source, target, amount);
      const digits = precision ?? getDefaultPrecision(category, target);
      const rounded = significant
        ? Number(result.toPrecision(Math.max(1, digits)))
        : Number(result.toFixed(digits));
      // Rounding an absolute-zero reading must never cross below absolute zero.
      const minimum = getUnitDefinition(category, target).min;
      const absoluteZero = category === 'temperature' && amount === getUnitDefinition(category, source).min;
      output = String(absoluteZero ? minimum : Math.max(minimum, rounded));
    }
  }

  const format = (value, unit) => {
    const number = Number(value);
    if (category === 'currency') {
      return new Intl.NumberFormat(undefined, {
        style: 'currency', currency: unit, maximumFractionDigits: Math.max(2, precision ?? 2),
      }).format(number);
    }
    // Intl supports only a subset of the catalog (for instance, no Kelvin).
    const symbol = getUnitDefinition(category, unit).symbol;
    return `${number.toLocaleString(undefined, { maximumSignificantDigits: 15 })} ${symbol}`;
  };

  return {
    calculation: category === 'currency' ? {
      source, target, rate: convertUnit(category, source, target, 1), amount: input.value, output,
    } : null,
    leftVal: input.right ? output : input.value,
    rightVal: input.right ? input.value : output,
    error,
    format,
    handleLeftChange: (event) => setInput({ right: false, value: event.target.value }),
    handleRightChange: (event) => setInput({ right: true, value: event.target.value }),
    swapSource: () => setInput((prev) => category === 'currency' && output !== ''
      ? { right:prev.right, value:output }
      : { ...prev, right:!prev.right }),
    reset: () => setInput({ right: false, value: '' }),
  };
}
