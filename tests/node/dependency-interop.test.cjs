const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const test = require('node:test');

test('the query-string copy used by xhr-request round-trips Unicode and spaces', () => {
  const fromConsumer = createRequire(require.resolve('xhr-request'));
  const query = fromConsumer('query-string');
  const input = { search: 'café + 42', type: 'a&b' };
  const encoded = query.stringify(input);
  assert.match(encoded, /caf%C3%A9%20%2B%2042/);
  assert.deepEqual({ ...query.parse(encoded) }, input);
});

test('the Jest environment can parse a document and an HTML fragment', () => {
  const fromEnvironment = createRequire(require.resolve('jest-environment-jsdom'));
  const { JSDOM } = fromEnvironment('jsdom');
  const dom = new JSDOM('<main><p>Ready</p></main>');
  try {
    const main = dom.window.document.querySelector('main');
    assert.equal(main.textContent, 'Ready');
    main.innerHTML = '<span title="1 &amp; 2">café</span>';
    assert.equal(main.firstElementChild.title, '1 & 2');
    assert.equal(main.firstElementChild.textContent, 'café');
  } finally {
    dom.window.close();
  }
});
