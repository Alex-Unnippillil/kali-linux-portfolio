import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSmokePage } from '../../scripts/smoke-page.mjs';

test('a timely page belongs to the check and receives its context options', async () => {
  const options = { baseURL: 'http://localhost:3000' };
  const page = { close: () => assert.fail('closed before use') };
  const browser = { newPage: async (actual) => {
    assert.equal(actual, options);
    return page;
  } };
  assert.equal(await openSmokePage(browser, options), page);
});

test('browser launch failures retain their original cause', async () => {
  const failure = new Error('unavailable');
  const browser = { newPage: async () => { throw failure; } };
  await assert.rejects(openSmokePage(browser, {}), failure);
});

test('a stalled page fails the check and a late context is released', { timeout: 2000 }, async () => {
  const opening = Promise.withResolvers();
  const closed = Promise.withResolvers();
  const browser = { newPage: () => opening.promise };
  await assert.rejects(openSmokePage(browser, {}, 5), /did not create a page within 5 ms/);
  opening.resolve({ close: () => closed.resolve() });
  await closed.promise;
});
