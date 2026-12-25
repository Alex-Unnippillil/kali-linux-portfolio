const calc = require('../apps/calculator/main');

beforeEach(() => {
  calc.setPreciseMode(false);
  calc.setProgrammerMode(false);
  calc.setBase(10);
});

it.each([
  ['2*-(3+4)', '-14'], ['-2^2', '-4'], ['(-2)^2', '4'], ['2^-2', '0.25'],
  ['1.2e-3+1e3', '1000.0012'], ['mod(7,3)', '1'], ['5 mod 3', '2'],
  ['2pi', String(Math.PI * 2)], ['2(3+4)', '14'], ['25%*80', '20'],
])('evaluates %s', (expr, answer) => expect(calc.evaluate(expr)).toBe(answer));

it.each(['', '1+', '1..4', '1 2', '3/0', 'unknown(3)', 'unknown+1', 'sin()', 'sqrt(-1)',
  '1,2', 'sin(1,2)', 'mod(1)', 'mod(1,0)', '()'])('rejects %s without changing Ans', (expr) => {
  calc.evaluate('42');
  expect(() => calc.evaluate(expr)).toThrow();
  expect(calc.getLastResult()).toBe(42);
});

it('uses programmer precedence, bitwise operations and strict base parsing', () => {
  calc.setProgrammerMode(true);
  calc.setBase(16);
  expect(calc.evaluate('AF & F')).toBe('F');
  expect(calc.evaluate('1 << 2+1')).toBe('8');
  expect(calc.evaluate('F0 | 2 ^ 1')).toBe('F3');
  expect(calc.evaluate('A >> 1')).toBe('5');
  expect(calc.evaluate('~F')).toBe('-10');
  calc.setBase(2);
  expect(() => calc.evaluate('102+1')).toThrow();
  expect(() => calc.evaluate('10/0')).toThrow();
  expect(calc.evaluate('10+1')).toBe('11');
  calc.setProgrammerMode(false);
  expect(calc.evaluate('2^3')).toBe('8');
  expect(calc.formatBase('7.5')).toBe('7.5');
});

it('keeps decimals in precise memory and supports signed operands', () => {
  calc.setPreciseMode(true);
  calc.memoryAdd('0.3');
  calc.memorySubtract('0.1');
  expect(calc.formatBase(calc.memoryRecall())).toBe('0.2');
  expect(calc.evaluate('2*-(0.1+0.2)')).toBe('-0.6');
});
