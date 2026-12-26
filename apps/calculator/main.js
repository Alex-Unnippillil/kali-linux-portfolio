// Shunting-yard evaluator and tokenizer for the calculator
// Exposes pure functions without DOM dependencies

const Decimal = require('decimal.js');

let preciseMode = false;
let programmerMode = false;
let currentBase = 10;
let lastResult = 0;
let memory = 0;

function setPreciseMode(on) {
  preciseMode = on;
  if (preciseMode) {
    if (typeof memory !== 'bigint') memory = new Decimal(memory);
    lastResult = new Decimal(lastResult);
  } else {
    memory = Decimal.isDecimal(memory) ? memory.toNumber() : memory;
    lastResult = Decimal.isDecimal(lastResult) ? lastResult.toNumber() : lastResult;
  }
}

function setProgrammerMode(on) {
  programmerMode = on;
}

function setBase(base) {
  currentBase = base;
}

// Keep integer literals exact during storage and conversion. The expression
// evaluator still enforces its own safe range for arithmetic and bitwise ops.
function integerLiteral(value, base) {
  const digits = String(value).trim();
  const prefix = { 2: '0b', 8: '0o', 10: '', 16: '0x' }[base];
  if (prefix === undefined || !/^[+-]?[0-9a-f]+$/i.test(digits)) return null;
  try {
    const magnitude = BigInt(prefix + digits.replace(/^[+-]/, ''));
    return digits.startsWith('-') ? -magnitude : magnitude;
  } catch {
    return null;
  }
}

function convertBase(val, from, to) {
  return integerLiteral(val, from)?.toString(to) ?? '0';
}

function formatBase(value, base = programmerMode ? currentBase : 10) {
  if (base === 10) return String(value);
  return convertBase(String(value), 10, base).toUpperCase();
}

function invalid(message, index = 0) {
  const error = new Error(message);
  error.index = index;
  throw error;
}

const mathPrecedence = { '+': 1, '-': 1, '*': 2, '/': 2, mod: 2, neg: 3, '^': 4 };
const programmerPrecedence = {
  '|': 1, '^': 2, '&': 3, '<<': 4, '>>': 4, '+': 5, '-': 5,
  '*': 6, '/': 6, mod: 6, neg: 7, '~': 7,
};

function tokenize(expr) {
  const tokens = [];
  // Keep token offsets for selecting the invalid input in the display.
  const pattern = programmerMode
    ? /\s+|<<|>>|[\da-z]+|./giy
    : /\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+|./giy;
  for (const match of expr.matchAll(pattern)) {
    let value = match[0];
    const start = match.index;
    if (!value.trim()) continue;
    const prev = tokens[tokens.length - 1];
    const unary = !prev || prev.type === 'operator' || prev.value === '(' || prev.type === 'comma';
    let type = 'operator';
    if (programmerMode && /^[\da-f]+$/i.test(value)) {
      const parsed = parseInt(value, currentBase);
      if (!Number.isSafeInteger(parsed) || [...value].some((digit) => parseInt(digit, 16) >= currentBase)) {
        invalid('Invalid digit or integer outside the supported range', start);
      }
      type = 'number';
      value = String(parsed);
    } else if (!programmerMode && /^[\d.]/.test(value)) {
      if (value === '.') invalid('Missing digits', start);
      type = 'number';
    } else if (/^[a-z]+$/i.test(value)) {
      const isCall = expr.slice(start + value.length).trimStart().startsWith('(');
      if (value.toLowerCase() === 'mod' && !unary) value = 'mod';
      else type = isCall ? 'func' : 'id';
    } else if (value === '(' || value === ')') type = 'paren';
    else if (value === ',') type = 'comma';
    else if (value === '-' && unary) value = 'neg';
    else if (value === '%' && !unary) type = 'percent';
    else {
      const precedence = programmerMode ? programmerPrecedence : mathPrecedence;
      if (!Object.hasOwn(precedence, value) || (unary !== (value === '~'))) {
        invalid(`Unexpected '${value}'`, start);
      }
    }
    if (!unary && prev.type !== 'func' && (value === '(' || type === 'id' || type === 'func')) {
      tokens.push({ type: 'operator', value: '*', start });
    }
    if ((type === 'comma' || value === ')') && unary) invalid('Missing value', start);
    tokens.push({ type, value, start });
  }
  return tokens;
}

// Shunting-yard with prefix signs and postfix percent. Prefix minus stays
// below exponentiation in math mode, while 2^-2 still binds the sign to 2.
function toRPN(tokens) {
  const output = [];
  const ops = [];
  const prec = programmerMode ? programmerPrecedence : mathPrecedence;
  for (const token of tokens) {
    const { type, value, start } = token;
    if (type === 'number' || type === 'id' || type === 'percent') {
      output.push(token);
    } else if (type === 'func' || value === '(' || value === 'neg' || value === '~') {
      ops.push({ ...token, commas: 0 });
    } else if (type === 'operator') {
      const rightAssoc = !programmerMode && value === '^';
      while (ops.length && ops.at(-1).type === 'operator') {
        const previous = prec[ops.at(-1).value];
        if (previous < prec[value] || (rightAssoc && previous === prec[value])) break;
        output.push(ops.pop());
      }
      ops.push(token);
    } else if (type === 'comma' || value === ')') {
      while (ops.length && ops.at(-1).value !== '(') output.push(ops.pop());
      if (!ops.length) invalid('Missing opening parenthesis', start);
      const fn = ops.at(-2);
      if (type === 'comma') {
        if (fn?.type !== 'func') invalid('Unexpected comma', start);
        ops.at(-1).commas++;
        continue;
      }
      const opening = ops.pop();
      if (fn?.type === 'func') {
        const expected = fn.value.toLowerCase() === 'mod' ? 2 : 1;
        if (opening.commas + 1 !== expected) invalid(`Expected ${expected} argument(s)`, start);
        ops.pop();
        output.push(expected === 2 ? { type: 'operator', value: 'mod', start } : fn);
      }
    }
  }
  while (ops.length) {
    const op = ops.pop();
    if (op.type === 'paren') invalid('Missing closing parenthesis', op.start);
    output.push(op);
  }
  return output;
}

function evalRPN(rpn, vars = {}) {
  const stack = [];
  for (const token of rpn) {
    if (token.type === 'number') {
      const num = preciseMode ? new Decimal(token.value) : Number(token.value);
      stack.push(num);
    } else if (token.type === 'id') {
      if (token.value.toLowerCase() === 'ans') {
        stack.push(lastResult);
      } else if (token.value.toLowerCase() === 'pi') {
        stack.push(preciseMode ? new Decimal(Math.PI) : Math.PI);
      } else if (token.value.toLowerCase() === 'e') {
        stack.push(preciseMode ? new Decimal(Math.E) : Math.E);
      } else if (Object.hasOwn(vars, token.value)) {
        const v = vars[token.value];
        const num = preciseMode ? new Decimal(v) : Number(v);
        stack.push(num);
      } else {
        invalid('Unknown variable', token.start);
      }
    } else if (token.value === 'neg' || token.value === '~' || token.type === 'percent') {
      if (!stack.length) invalid('Missing value', token.start);
      const a = stack.pop();
      if (token.value === '~') {
        if (!Number.isSafeInteger(Number(a))) invalid('Bitwise operations require integers', token.start);
        stack.push(~Number(a));
      } else if (token.value === 'neg') {
        stack.push(preciseMode ? new Decimal(a).negated() : -a);
      } else {
        stack.push(preciseMode ? Decimal.div(a, 100) : a / 100);
      }
    } else if (token.type === 'func') {
      if (!stack.length) invalid('Missing argument', token.start);
      const a = stack.pop();
      const fnName = token.value.toLowerCase();
      const value = Decimal.isDecimal(a) ? a.toNumber() : a;
      let resultVal;
      switch (fnName) {
        case 'sin':
          resultVal = Math.sin(value);
          break;
        case 'cos':
          resultVal = Math.cos(value);
          break;
        case 'tan':
          resultVal = Math.tan(value);
          break;
        case 'sqrt':
          resultVal = Math.sqrt(value);
          break;
        case 'abs':
          resultVal = Math.abs(value);
          break;
        case 'log':
          resultVal = Math.log10 ? Math.log10(value) : Math.log(value) / Math.LN10;
          break;
        case 'ln':
          resultVal = Math.log(value);
          break;
        case 'floor':
          resultVal = Math.floor(value);
          break;
        case 'ceil':
          resultVal = Math.ceil(value);
          break;
        case 'round':
          resultVal = Math.round(value);
          break;
        default:
          invalid('Unknown function', token.start);
      }
      stack.push(preciseMode ? new Decimal(resultVal) : resultVal);
    } else if (token.type === 'operator') {
      if (stack.length < 2) invalid('Missing operand', token.start);
      const b = stack.pop();
      const a = stack.pop();
      let res;
      if (programmerMode && ![a, b].every((n) => Number.isSafeInteger(Number(n)))) {
        invalid('Programmer mode requires integers', token.start);
      }
      switch (token.value) {
        case '&': res = a & b; break;
        case '|': res = a | b; break;
        case '<<': res = a << b; break;
        case '>>': res = a >> b; break;
        case 'mod': res = preciseMode ? Decimal.mod(a, b) : a % b; break;
        case '+':
          res = preciseMode ? Decimal.add(a, b) : a + b;
          break;
        case '-':
          res = preciseMode ? Decimal.sub(a, b) : a - b;
          break;
        case '*':
          res = preciseMode ? Decimal.mul(a, b) : a * b;
          break;
        case '/':
          if (Number(b) === 0) invalid('Cannot divide by zero', token.start);
          res = programmerMode ? Math.trunc(a / b) : preciseMode ? Decimal.div(a, b) : a / b;
          break;
        case '^':
          res = programmerMode ? a ^ b : preciseMode ? Decimal.pow(a, b) : a ** b;
          break;
      }
      stack.push(res);
    }
    const top = stack.at(-1);
    if (Decimal.isDecimal(top) ? !top.isFinite() : !Number.isFinite(top)) {
      invalid('Result is outside the supported range', token.start);
    }
  }
  if (stack.length !== 1) invalid('Enter a complete expression');
  return stack[0];
}

// Saving a variable or validating a formula must preserve Ans. Keep the
// value independent of the current display base, including hexadecimal.
function evaluateValue(expression, vars = {}) {
  let scope = { ...vars };
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('calc-vars');
      if (raw) scope = { ...JSON.parse(raw), ...scope };
    } catch {
      // ignore
    }
  }
  const result = evalRPN(toRPN(tokenize(expression)), scope);
  if (programmerMode && !Number.isSafeInteger(Number(result))) {
    invalid('Programmer mode requires a safe integer result');
  }
  return result;
}

function evaluate(expression, vars = {}) {
  const result = evaluateValue(expression, vars);
  lastResult = result;
  return formatBase(result);
}

function changeMemory(expr, subtract) {
  let evaluated;
  if (programmerMode || typeof memory === 'bigint') {
    const base = programmerMode ? currentBase : 10;
    const literal = integerLiteral(expr, base);
    if (literal === null) evaluated = evaluate(expr);
    const value = literal ?? integerLiteral(evaluated, base);
    const prior = integerLiteral(Decimal.isDecimal(memory) ? memory.toFixed() : memory, 10);
    if (programmerMode && prior === null) invalid('Memory contains a fraction. Use basic mode to adjust it.');
    if (value !== null && prior !== null) {
      if (literal !== null && Number.isSafeInteger(Number(literal))) {
        lastResult = preciseMode ? new Decimal(literal.toString()) : Number(literal);
      }
      memory = subtract ? prior - value : prior + value;
      return memory;
    }
    if (typeof memory === 'bigint' && !Number.isSafeInteger(Number(memory))) {
      invalid('Use whole numbers with a large integer in memory');
    }
  }
  const value = evaluated ?? evaluate(expr);
  const delta = subtract ? -1 : 1;
  memory = preciseMode
    ? Decimal.add(String(memory), Decimal.mul(value, delta))
    : Number(memory) + Number(value) * delta;
  return memory;
}

function memoryAdd(expr) {
  return changeMemory(expr, false);
}

function memorySubtract(expr) {
  return changeMemory(expr, true);
}

function memoryRecall() {
  return preciseMode || typeof memory === 'bigint' ? memory.toString() : memory;
}

function getLastResult() {
  return lastResult;
}

module.exports = {
  tokenize,
  toRPN,
  evalRPN,
  evaluateValue,
  evaluate,
  setPreciseMode,
  setProgrammerMode,
  setBase,
  convertBase,
  integerLiteral,
  formatBase,
  memoryAdd,
  memorySubtract,
  memoryRecall,
  getLastResult,
};
