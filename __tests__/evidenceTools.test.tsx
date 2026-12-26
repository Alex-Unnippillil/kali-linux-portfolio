import React from 'react';
import { webcrypto } from 'node:crypto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ChecksumManifest, LogTimeline } from '../components/apps/toolkit/EvidenceTools';

const input = (name: string) => screen.getByLabelText(name);
const button = (name: string) => screen.getByRole('button', { name });
const change = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const select = (name: string, ...files: object[]) => fireEvent.change(input(name), { target: { files } });
const file = (name: string, content = '') => ({
  name, size: content.length, arrayBuffer: jest.fn(async () => new TextEncoder().encode(content).buffer),
});
const abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const empty = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

describe('Log Timeline', () => {
  it('orders offset timestamps in UTC and filters text, severity and an exclusive end', () => {
    render(<LogTimeline />);
    change('Log text', [
      '2024-03-01T00:05:00Z WARN Check queue',
      '[2024-03-01T01:00:00+01:00] [WARNING] Queue empty',
      '2024-03-01T00:01:00Z INFO Ready',
      '2024-02-30T00:00:00Z ERROR Impossible date',
      'Not a timestamp',
    ].join('\n'));
    expect(screen.getByText('2 invalid lines')).toBeVisible();
    const events = () => within(screen.getByRole('list', { name: 'Filtered events' })).getAllByRole('listitem');
    expect(events()[0]).toHaveTextContent('2024-03-01T00:00:00.000Z');
    change('Sort order', 'newest');
    expect(events()[0]).toHaveTextContent('Check queue');
    change('Severity', 'WARN');
    expect(events()).toHaveLength(2);
    change('Search events', 'EMPTY');
    expect(events()[0]).toHaveTextContent('Queue empty');
    change('Search events', '');
    change('Before UTC', '2024-03-01T00:05');
    expect(events()).toHaveLength(1);
    change('From UTC', '2024-03-01T00:05');
    expect(screen.getByRole('alert')).toHaveTextContent('later');
    expect(button('Export filtered')).toBeDisabled();
    fireEvent.click(button('Clear filters'));
    expect(events()).toHaveLength(3);
  });

  it('imports UTF-8 text and exports only the visible filter, with normalized safe plain-text lines', async () => {
    const create = jest.fn((_value: Blob) => 'blob:local');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      render(<LogTimeline />);
      const data = '2024-01-01T02:00:00+02:00 ERROR <b>sample</b>\u0007ready\n2024-01-01T03:00:00Z INFO Hidden';
      select('Import log file', file('sample.log', data));
      await waitFor(() => expect(input('Log text')).toHaveValue(data));
      change('Severity', 'ERROR');
      expect(create).not.toHaveBeenCalled();
      jest.useFakeTimers();
      fireEvent.click(button('Export filtered'));
      expect(click).toHaveBeenCalledTimes(1);
      expect(click.mock.instances[0]).toHaveProperty('download', 'timeline-utc.txt');
      jest.runOnlyPendingTimers();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local');
      jest.useRealTimers();
      const blob = create.mock.calls[0][0];
      expect(blob.type).toContain('text/plain');
      const reader = new FileReader();
      const result = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
      reader.readAsText(blob);
      expect(await result).toBe('2024-01-01T00:00:00.000Z ERROR <b>sample</b> ready\n');
    } finally {
      jest.useRealTimers();
      click.mockRestore();
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('limits imports before reading and pages long logs without dropping events', () => {
    render(<LogTimeline />);
    const big = { ...file('big.log'), size: 1024 * 1024 + 1 };
    select('Import log file', big);
    expect(big.arrayBuffer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('1 MiB');
    change('Log text', 'bad\n'.repeat(10001));
    expect(screen.getByRole('alert')).toHaveTextContent('10,000');
    change('Log text', '2024-01-01T00:00:00Z DEBUG Example\n'.repeat(26));
    fireEvent.click(button('Next'));
    expect(screen.getByText('Line 26')).toBeVisible();
    change('Search events', 'Example');
    expect(screen.getByText('Page 1 of 2')).toBeVisible();
    fireEvent.click(button('Clear log'));
    expect(button('Export filtered')).toBeDisabled();
  });
});

describe('Checksum Manifest', () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis.crypto, 'subtle');
  beforeEach(() => { Object.defineProperty(globalThis.crypto, 'subtle', { configurable: true, value: webcrypto.subtle }); });
  afterEach(() => {
    if (prior) Object.defineProperty(globalThis.crypto, 'subtle', prior);
    else Reflect.deleteProperty(globalThis.crypto, 'subtle');
  });

  it('uses real SHA-256 for both sample files and invalidates old results immediately', async () => {
    render(<ChecksumManifest />);
    fireEvent.click(button('Verify files'));
    expect(await screen.findByText('2 matched · 0 issues')).toBeVisible();
    change('Manifest text', abc + '  edited.txt');
    expect(screen.queryByText('2 matched · 0 issues')).toBeNull();
    fireEvent.click(button('Clear all'));
    expect(button('Verify files')).toBeDisabled();
    fireEvent.click(button('Load sample'));
    expect(button('Verify files')).toBeEnabled();
  });

  it('imports binary and text markers, treats names literally and never reads unlisted files', async () => {
    render(<ChecksumManifest />);
    const manifest = [abc.toUpperCase() + '  A note.txt', empty + ' *other.bin', empty + '  missing', empty + '  failed'].join('\r\n');
    select('Import manifest', file('checks.sha256', manifest));
    await waitFor(() => expect(input('Manifest text')).toHaveValue(manifest.replace(/\r/g, '')));
    const present = file('A note.txt', 'abc');
    const extra = file('unlisted');
    select('Files to verify', present, extra, file('other.bin', 'xxx'),
      { ...file('failed'), arrayBuffer: async () => { throw new Error(); } });
    expect(present.arrayBuffer).not.toHaveBeenCalled();
    fireEvent.click(button('Verify files'));
    expect(await screen.findByText('1 matched · 4 issues')).toBeVisible();
    for (const state of ['Matched', 'Mismatch', 'Read failed', 'Missing file', 'Not listed']) {
      expect(screen.getByText(state)).toBeVisible();
    }
    expect(extra.arrayBuffer).not.toHaveBeenCalled();
  });

  it('rejects paths, ambiguous names, malformed digests and excessive sizes before verification', () => {
    render(<ChecksumManifest />);
    for (const bad of ['../entry', 'folder\\name', 'C:entry', '..']) {
      change('Manifest text', abc + '  ' + bad);
      expect(screen.getByRole('alert')).toHaveTextContent('plain file name');
      expect(button('Verify files')).toBeDisabled();
    }
    change('Manifest text', '123  example');
    expect(screen.getByRole('alert')).toHaveTextContent('SHA-256');
    change('Manifest text', abc + '  a\n' + empty + ' *a');
    expect(screen.getByRole('alert')).toHaveTextContent('repeats');
    change('Manifest text', abc + '  a');
    select('Files to verify', file('a'), file('a'));
    expect(screen.getByRole('alert')).toHaveTextContent('distinct');
    const big = { ...file('a'), size: 20 * 1024 * 1024 + 1 };
    select('Files to verify', big);
    expect(screen.getByRole('alert')).toHaveTextContent('20 MiB');
    expect(big.arrayBuffer).not.toHaveBeenCalled();
    expect(button('Verify files')).toBeDisabled();
    select('Files to verify', ...Array.from({ length: 6 }, (_, i) => ({ name: 'file' + i, size: 20 * 1024 * 1024 })));
    expect(screen.getByRole('alert')).toHaveTextContent('100 MiB');
    select('Files to verify', ...Array.from({ length: 51 }, (_, i) => file('file' + i)));
    expect(screen.getByRole('alert')).toHaveTextContent('50 files');
  });

  it('cancels pending verification before reading the next file', async () => {
    render(<ChecksumManifest />);
    let release: (bytes: ArrayBuffer) => void = () => {};
    const pending = new Promise<ArrayBuffer>(resolve => { release = resolve; });
    const last = file('empty.bin');
    select('Files to verify', { ...file('notes.txt'), arrayBuffer: () => pending }, last);
    fireEvent.click(button('Verify files'));
    expect(screen.getByRole('progressbar')).toBeVisible();
    fireEvent.click(button('Cancel'));
    release(new ArrayBuffer(0));
    await pending;
    expect(screen.getByText('Verification cancelled.')).toBeVisible();
    expect(last.arrayBuffer).not.toHaveBeenCalled();
    expect(button('Verify files')).toBeEnabled();
  });
});
