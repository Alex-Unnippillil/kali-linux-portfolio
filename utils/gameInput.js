const isTextInput = (el) => {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
};

export const shouldHandleGameKey = (event, { isFocused = true } = {}) => {
  if (!isFocused || event.defaultPrevented || event.isComposing ||
    event.ctrlKey || event.metaKey || event.altKey) return false;
  if ((event.key === 'Enter' || event.key === ' ') &&
      event.target instanceof HTMLElement && event.target.closest('button, a[href]')) return false;
  if (isTextInput(event.target)) return false;
  return true;
};

export const consumeGameKey = (event) => {
  if (event?.cancelable) {
    event.preventDefault();
  }
  if (event?.stopPropagation) {
    event.stopPropagation();
  }
};

export const isTextInputEventTarget = isTextInput;

const keySymbols = { ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→', ArrowDown: '↓' };

export const shortGameKey = (key) => {
  const name = formatGameKey(key);
  return keySymbols[name] || name;
};

export const formatGameKey = (key) => {
  if (!key) return '';
  if (key === ' ') return 'Space';
  const lower = key.toLowerCase();
  if (lower === 'escape') return 'Esc';
  if (lower === 'arrowup') return 'ArrowUp';
  if (lower === 'arrowdown') return 'ArrowDown';
  if (lower === 'arrowleft') return 'ArrowLeft';
  if (lower === 'arrowright') return 'ArrowRight';
  if (key.length === 1) return key.toUpperCase();
  return key;
};
