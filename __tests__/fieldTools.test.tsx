import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';
import { convertText, identify, readCase } from '../components/apps/toolkit/fieldData';
import { CaseNotes, FileSignature, TextFormats } from '../components/apps/toolkit/FieldTools';
import { parseSummary } from '../components/apps/toolkit/CaptureImport';
import { companions } from '../data/companions';
import { toolkit } from '../data/toolkit';
import { categoriesFor } from '../components/menu/launcherCatalog';

Object.assign(globalThis, { TextDecoder, TextEncoder });

test('each local tool is reachable in its topic, including shared topics', () => {
  for (const item of toolkit) {
    const category = categoriesFor('all').find((c) => c.id === 'topic-' + item.topic);
    expect(category?.matches?.({ ...item, aliases: [...item.aliases], icon: '' })).toBe(true);
    expect(companions(item.id).length).toBeGreaterThan(0);
    expect(companions(item.id).some((x) => x.id === item.id)).toBe(false);
  }
});

test('only a recognized header allows an extension comparison', () => {
  const zip = Uint8Array.of(80, 75, 3, 4);
  expect(identify(zip, 'REPORT.DOCX').matches).toBe(true);
  expect(identify(zip, 'image.jpg').matches).toBe(false);
  expect(identify(zip, 'case').matches).toBeNull();
  expect(identify(zip.slice(0, 3), 'truncated.zip').size).toBe(0);
  expect(identify(new TextEncoder().encode('RIFF1234WEBP'), 'image.webp').format).toBe('WebP');
});

test('the file preview limits reads to the header and resets cleanly', async () => {
  const slice = jest
    .fn()
    .mockReturnValue({ arrayBuffer: async () => Uint8Array.of(37, 80, 68, 70, 45).buffer });
  render(<FileSignature />);
  fireEvent.change(screen.getByLabelText('Choose a file'), {
    target: { files: [{ name: 'report.png', size: 2048, slice }] },
  });
  expect(await screen.findByText('PDF')).toBeVisible();
  expect(slice).toHaveBeenCalledWith(0, 256);
  expect(screen.getByText(/Unusual extension/)).toBeVisible();
  fireEvent.click(screen.getByText('Use sample'));
  expect(screen.getByText('PNG')).toBeVisible();
});

test('format conversion handles Unicode, binary bytes and malformed inputs', () => {
  for (const format of ['Base64', 'URL component', 'Hex bytes'] as const) {
    const input = '✓ case + €';
    const encoded = convertText(input, 'UTF-8 text', format);
    expect(convertText(encoded.result, format, 'UTF-8 text').result).toBe(input);
  }
  expect(convertText('/w==', 'Base64', 'Hex bytes').result).toBe('FF');
  expect(() => convertText('AA!', 'Base64', 'UTF-8 text')).toThrow(/Base64/);
  expect(() => convertText('FF', 'Hex bytes', 'UTF-8 text')).toThrow(/UTF-8/);
  expect(() => convertText('%', 'URL component', 'Base64')).toThrow(/percent/);
  expect(() => convertText('x'.repeat(65537), 'UTF-8 text', 'Hex bytes')).toThrow(/65,536/);
});

test('the swap control reverses the direction and invalid text clears stale results', () => {
  render(<TextFormats />);
  fireEvent.change(screen.getByLabelText('Input'), { target: { value: 'abc' } });
  expect(screen.getByLabelText('Result')).toHaveValue('YWJj');
  fireEvent.click(screen.getByText(/Swap formats/));
  expect(screen.getByLabelText('Result')).toHaveValue('abc');
  fireEvent.change(screen.getByLabelText('Input'), { target: { value: '!' } });
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByLabelText('Result')).toHaveValue('');
  expect(screen.getByText('Copy result')).toBeDisabled();
});

test('case imports keep only valid notes, with a bounded count and real calendar dates', () => {
  const note = { time: '2024-02-29T12:30', text: 'test', kind: 'Observation' };
  const load = (notes: unknown[]) => readCase(JSON.stringify({ name: 'test case', notes }));
  expect(load([{ ...note, extra: true }]).notes).toEqual([note]);
  expect(() => load([{ ...note, time: '2025-02-29T12:30' }])).toThrow();
  expect(() => load(Array(101).fill(note))).toThrow();
  expect(() => load([{ ...note, kind: 'unknown' }])).toThrow();
});

test('case entries can be added, edited, protected from replacement and removed', () => {
  render(<CaseNotes />);
  const click = (s: string) => fireEvent.click(screen.getByRole('button', { name: s }));
  const enter = (s: string) => fireEvent.change(screen.getByLabelText('Entry'), { target: { value: s } });
  click('New case');
  enter('First entry');
  click('Add entry');
  click('Edit');
  enter('Correction');
  click('Update entry');
  click('Load sample');
  expect(screen.getByRole('alert')).toHaveTextContent('Replace');
  click('Cancel');
  expect(screen.getByText('Correction')).toBeVisible();
  click('Remove');
  click('Confirm removal');
  expect(screen.queryByText('Correction')).toBeNull();
});

test('CSV imports discard unrelated fields and reject malformed lengths and columns', () => {
  const row = '"No.","Protocol","Info","Length"\n"1","DNS","ignored, ""quoted""","87"';
  expect(parseSummary(row)).toEqual([[0, 'DNS', 87]]);
  for (const bad of [
    'Time,Info\n1,x',
    'Protocol,Length\nDNS,-3',
    'Protocol,Length\n"INCOMPLETE,5',
    'Protocol,Length',
  ]) {
    expect(() => parseSummary(bad)).toThrow();
  }
});

test('a delayed case read respects current edits and a more recent import', async () => {
  render(<CaseNotes />);
  const open = screen.getByLabelText('Open case');
  const load = (text: Promise<string>) => fireEvent.change(open, { target: { files: [{ size: 120, text: () => text }] } });
  let finish!: (value: string) => void;
  load(new Promise<string>(done => { finish = done; }));
  fireEvent.change(screen.getByLabelText('Entry'), { target: { value: 'Pending entry' } });
  await act(async () => finish(JSON.stringify({ name:'Restored', notes: [] })));
  expect(screen.getByRole('alert')).toHaveTextContent('Restored');
  expect(screen.getByLabelText('Entry')).toHaveValue('Pending entry');
  load(new Promise<string>(done => { finish = done; }));
  await act(async () => { load(Promise.resolve('invalid')); });
  await act(async () => finish(JSON.stringify({ name:'Older import', notes: [] })));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByLabelText('Entry')).toHaveValue('Pending entry');
  expect(screen.getByRole('status')).toHaveTextContent('unchanged');
});

test('packet summaries reject ambiguous headers and malformed quoting', () => {
  for (const row of ['Length,Protocol,Length\n4,DNS,5', 'Protocol,Length\nDNS,1"2"', 'Protocol,Length\nDNS,"1"2']) {
    expect(() => parseSummary(row)).toThrow();
  }
});
