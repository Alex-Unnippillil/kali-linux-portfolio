import { act, renderHook, waitFor } from '@testing-library/react';
import useOPFSJson from '../hooks/useOPFSJson';

const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'storage', original);
  else delete navigator.storage;
});

function mockStorage(text) {
  const write = jest.fn();
  const close = jest.fn();
  const handle = {
    getFile: async () => ({ text: async () => text }),
    createWritable: async () => ({ write, close }),
  };
  const getFileHandle = jest.fn(async () => handle);
  Object.defineProperty(navigator, 'storage', {
    configurable: true,
    value: { getDirectory: async () => ({ getFileHandle }) },
  });
  return { write, close, getFileHandle };
}

it('reads once across renders with inline defaults and never rewrites unreadable data', async () => {
  const storage = mockStorage('{bad');
  const { result, rerender } = renderHook(() => useOPFSJson('best.json', {}));
  await waitFor(() => expect(result.current[2]).toBe(true));
  const first = result.current[0];
  rerender();
  await act(async () => {});
  expect(result.current[0]).toBe(first);
  expect(storage.getFileHandle).toHaveBeenCalledTimes(1);
  expect(storage.write).not.toHaveBeenCalled();
});

it('serializes saves so a slow writer cannot roll back the next score', async () => {
  const storage = mockStorage('{"best":2}');
  const { result } = renderHook(() => useOPFSJson('scores.json', {}));
  await waitFor(() => expect(result.current[0]).toEqual({ best: 2 }));
  let finish;
  storage.close.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  let saved;
  await act(async () => {
    const save = result.current[1];
    saved = Promise.all([save({ best: 4 }), save({ best: 8 })]);
  });
  expect(storage.write).toHaveBeenCalledTimes(1);
  expect(result.current[0]).toEqual({ best: 8 });
  finish();
  await expect(saved).resolves.toEqual([true, true]);
  expect(storage.write).toHaveBeenLastCalledWith('{"best":8}');
});
