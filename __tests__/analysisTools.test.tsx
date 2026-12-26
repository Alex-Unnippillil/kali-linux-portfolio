import React from 'react';
import { webcrypto } from 'node:crypto';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AnalysisTools from '../components/apps/toolkit/AnalysisTools';
import { copyToClipboard } from '../utils/clipboard';

jest.mock('../utils/clipboard', () => ({ copyToClipboard: jest.fn() }));

const copy = jest.mocked(copyToClipboard);
const change = (name: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));

beforeEach(() => { copy.mockReset(); });

it('keeps volume totals independent from the path filter and resets it on volume change', () => {
  render(<AnalysisTools id="storage-map" />);
  expect(screen.getByText('32 GiB free')).toBeVisible();
  change('Filter directories', 'VIDeo');
  expect(screen.getByText('/home/Videos')).toBeVisible();
  expect(screen.getByText('24 GiB shown')).toBeVisible();
  expect(screen.getByText('32 GiB free')).toBeVisible();
  change('Filter directories', 'missing');
  expect(screen.getByText('No directories match.')).toBeVisible();
  change('Sample volume', '1');
  expect(screen.getByLabelText('Filter directories')).toHaveValue('');
  expect(screen.getByText('/usr')).toBeVisible();
  expect(screen.getByText('14 GiB free')).toBeVisible();
});

it('lists simultaneous sessions and excludes handoffs at the same minute', () => {
  render(<AnalysisTools id="session-review" />);
  expect(screen.getByText('2 overlapping pairs')).toBeVisible();
  expect(screen.getByText('30 min')).toBeVisible();
  expect(screen.getByText('40 min')).toBeVisible();
  expect(screen.getByText('16:00 – 17:40')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Only overlapping sessions'));
  expect(screen.queryByText('16:00 – 17:40')).toBeNull();
  change('Sample account', '1');
  expect(screen.getByText('0 overlapping pairs')).toBeVisible();
  expect(screen.getByText('No simultaneous sessions.')).toBeVisible();
  fireEvent.click(screen.getByLabelText('Only overlapping sessions'));
  expect(screen.getByText('Library desktop')).toBeVisible();
});

it('aggregates the selected minute by packet count or byte volume', () => {
  render(<AnalysisTools id="capture-stats" />);
  change('Sample minute', '0');
  expect(screen.getByText(/5 packets · 2004 bytes/)).toBeVisible();
  expect(button(/^TLS/)).toHaveAttribute('aria-pressed', 'true');
  click(/^DNS/);
  expect(screen.getByText('202 bytes')).toBeVisible();
  change('Rank by', 'packets');
  expect(button(/^DNS/)).toHaveTextContent('2 packets · 40.0%');
  change('Sample minute', '1');
  expect(button(/^QUIC/)).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('3324 bytes')).toBeVisible();
});

it('excludes resolver timeouts from mean latency, including an hour with no successes', () => {
  render(<AnalysisTools id="dns-health" />);
  expect(screen.getByText('90.0% success')).toBeVisible();
  click(/^10:00/);
  expect(screen.getByText('60.0% success')).toBeVisible();
  expect(screen.getByText('79 ms mean response time')).toBeVisible();
  change('Sample resolver', '1');
  click(/^12:00/);
  expect(screen.getByText('5 of 5 requests failed')).toBeVisible();
  expect(screen.getByText('No latency data for this hour.')).toBeVisible();
  click('All hours');
  expect(screen.getByText('83.3% success')).toBeVisible();
});

it('only writes the masked preview after a click, preserves dates and handles clearing', async () => {
  copy.mockResolvedValue(true);
  render(<AnalysisTools id="redaction-desk" />);
  const preview = screen.getByLabelText('Masked preview');
  expect(preview).toHaveValue('Please send the draft to [email].\nCall [phone] for questions.');
  change('Original text', '2024-01-31\nWrite to A.B+orders@example.test or call (202) 555-0106.');
  const expected = '2024-01-31\nWrite to [email] or call [phone].';
  expect(preview).toHaveValue(expected);
  expect(copy).not.toHaveBeenCalled();
  click('Copy preview');
  expect(await screen.findByText('Copied')).toBeVisible();
  expect(copy).toHaveBeenCalledWith(expected);
  click('Clear text');
  expect(preview).toHaveValue('');
  expect(button('Copy preview')).toBeDisabled();
  expect(screen.queryByText('Copied')).toBeNull();
});

it('deduplicates retention dates and handles leap years and empty policies', () => {
  render(<AnalysisTools id="backup-calendar" />);
  change('Daily', '1');
  change('Weekly', '1');
  change('Monthly', '1');
  expect(screen.getByText('1 unique date')).toBeVisible();
  expect(screen.getByText('Daily · Weekly · Monthly')).toBeVisible();
  change('Keep through', '2024-03-01');
  expect(screen.getByText('3 unique dates')).toBeVisible();
  const list = within(screen.getByRole('list', { name: 'Retention dates' }));
  expect(list.getByText('2024-02-29')).toBeVisible();
  expect(list.getByText('2024-02-25')).toBeVisible();
  change('Daily', '91');
  expect(screen.getByRole('alert')).toHaveTextContent('0 to 90');
  for (const field of ['Daily', 'Weekly', 'Monthly']) change(field, '0');
  expect(screen.getByRole('alert')).toHaveTextContent('at least one');
  change('Keep through', '');
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a date');
});

it('calculates SHA-256 locally on demand, checks the optional value and rejects oversized files before reading', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis.crypto, 'subtle');
  Object.defineProperty(globalThis.crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
  try {
    render(<AnalysisTools id="file-integrity" />);
    const file = screen.getByLabelText('Local file');
    const read = jest.fn(async () => new TextEncoder().encode('abc').buffer);
    const select = (size: number) => fireEvent.change(file, { target: { files: [{ size, arrayBuffer: read }] } });
    expect(button('Calculate SHA-256')).toBeDisabled();
    select(3);
    expect(read).not.toHaveBeenCalled();
    click('Calculate SHA-256');
    const digest = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    expect(await screen.findByText(digest)).toBeVisible();
    change(/Expected SHA-256/, 'xyz');
    expect(screen.getByRole('alert')).toHaveTextContent('64 hexadecimal');
    change(/Expected SHA-256/, digest.toUpperCase());
    expect(screen.getByText('Digests match.')).toBeVisible();
    change(/Expected SHA-256/, '0'.repeat(64));
    expect(screen.getByText('Digests differ.')).toBeVisible();
    select(20 * 1024 * 1024 + 1);
    expect(screen.queryByText(digest)).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('20 MiB');
    expect(button('Calculate SHA-256')).toBeDisabled();
    expect(read).toHaveBeenCalledTimes(1);
  } finally {
    if (previous) Object.defineProperty(globalThis.crypto, 'subtle', previous);
    else Reflect.deleteProperty(globalThis.crypto, 'subtle');
  }
});

it('converts fractional negative Unix time and ISO offsets, rejects impossible dates and handles clipboard denial', async () => {
  copy.mockResolvedValue(false);
  render(<AnalysisTools id="time-converter" />);
  change('Timestamp', '-0.001');
  expect(screen.getByText('1969-12-31T23:59:59.999Z')).toBeVisible();
  change('Input format', '1');
  expect(screen.getByLabelText('Timestamp')).toHaveValue('-1');
  change('Input format', '2');
  change('Timestamp', '2023-02-29T09:00:00Z');
  expect(screen.getByRole('alert')).toHaveTextContent('valid date');
  change('Timestamp', '2024-02-29');
  expect(screen.getByText('2024-02-29T00:00:00.000Z')).toBeVisible();
  change('Timestamp', '2024-02-29T05:30:00+05:30');
  expect(screen.getByText('2024-02-29T00:00:00.000Z')).toBeVisible();
  change('Display time zone', 'Asia/Kolkata');
  expect(screen.getByText(/29 Feb 2024.*05:30:00/)).toBeVisible();
  click('Copy ISO 8601');
  expect(copy).toHaveBeenCalledWith('2024-02-29T00:00:00.000Z');
  expect(await screen.findByText(/Clipboard unavailable/)).toBeVisible();
  change('Timestamp', '');
  expect(screen.getByRole('alert')).toBeVisible();
});
