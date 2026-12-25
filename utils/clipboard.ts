export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      const previous = document.activeElement;
      try {
        textarea.focus();
        textarea.select();
        return document.execCommand('copy') === true;
      } finally {
        textarea.remove();
        if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
      }
    }
    return true;
  } catch {
    return false;
  }
};

export default copyToClipboard;
