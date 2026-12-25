// Browser.newPage has no timeout option. A stalled context must fail its
// own check instead of holding every later browser and the JSON report open.
export async function openSmokePage(browser, options, timeoutMs = 30000) {
  let expired = false;
  let timer;
  const opening = browser.newPage(options).then((page) => {
    if (expired) return page.close();
    return page;
  });
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new Error(`Browser did not create a page within ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([opening, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
