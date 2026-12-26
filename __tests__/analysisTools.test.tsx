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

it('masks selected phrases without exposing partial matches, then reviews, undoes and copies only the preview', async () => {
  copy.mockResolvedValue(true);
  render(<AnalysisTools id="redaction-desk" />);
  const source = screen.getByLabelText('Original text') as HTMLTextAreaElement;
  const preview = screen.getByLabelText('Masked preview') as HTMLTextAreaElement;
  const message = 'Jordan at team@example.test\nCall +1 (202) 555-0148';
  change('Original text', message);
  source.setSelectionRange(0, 0);
  click('Mask selection');
  expect(screen.getByText(/Select a word or phrase/)).toBeVisible();
  source.setSelectionRange(0, 6);
  click('Mask selection');
  expect(source).toHaveValue(message);
  expect(source).toHaveAttribute('readonly');
  expect(preview).toHaveValue('[redacted] at [email]\nCall [phone]');
  click('Review next');
  expect(source).toHaveFocus();
  expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('Jordan');
  click('Review next');
  expect(source.value.slice(source.selectionStart, source.selectionEnd)).toBe('team@example.test');
  source.setSelectionRange(3, 12);
  click('Mask selection');
  expect(preview).toHaveValue('[redacted]\nCall [phone]');
  click('Undo mask');
  click('Select preview');
  expect(preview).toHaveFocus();
  expect(preview.selectionEnd - preview.selectionStart).toBe(preview.value.length);
  expect(copy).not.toHaveBeenCalled();
  click('Copy preview');
  expect(await screen.findByText('Copied')).toBeVisible();
  expect(copy).toHaveBeenCalledWith('[redacted] at [email]\nCall [phone]');
  click('Clear masks');
  expect(source).not.toHaveAttribute('readonly');
  expect(preview).toHaveValue('Jordan at [email]\nCall [phone]');
});

it('downloads one transparent all-day calendar event for each unique restore date', async () => {
  const create = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const revoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  const makeUrl = jest.fn((_blob: Blob) => 'blob:calendar-test');
  const release = jest.fn();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: makeUrl });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: release });
  const download = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    render(<AnalysisTools id="backup-calendar" />);
    change('Daily', '2');
    change('Weekly', '1');
    change('Monthly', '1');
    expect(makeUrl).not.toHaveBeenCalled();
    jest.useFakeTimers();
    click('Download ICS');
    expect(download).toHaveBeenCalledTimes(1);
    expect(download.mock.instances[0]).toHaveAttribute('download', 'backup-2026-05-31.ics');
    jest.advanceTimersByTime(1000);
    expect(release).toHaveBeenCalledWith('blob:calendar-test');
    jest.useRealTimers();
    const file = makeUrl.mock.calls[0][0];
    expect(file.type).toContain('text/calendar');
    const calendar = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
    expect(calendar).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2.0/);
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(calendar.match(/DTSTART;VALUE=DATE:20260531/g)).toHaveLength(1);
    expect(calendar).toContain('SUMMARY:Restore point - Daily / Weekly / Monthly');
    expect(calendar).toContain('DTSTART;VALUE=DATE:20260530\r\nDURATION:P1D');
    expect(calendar).toContain('TRANSP:TRANSPARENT');
    expect(calendar).toMatch(/END:VCALENDAR\r\n$/);
    change('Weekly', '53');
    expect(screen.queryByRole('button', { name: 'Download ICS' })).toBeNull();
  } finally {
    jest.useRealTimers();
    download.mockRestore();
    if (create) Object.defineProperty(URL, 'createObjectURL', create);
    else Reflect.deleteProperty(URL, 'createObjectURL');
    if (revoke) Object.defineProperty(URL, 'revokeObjectURL', revoke);
    else Reflect.deleteProperty(URL, 'revokeObjectURL');
  }
});

it('preserves input line numbers and order while copying only valid batch conversions', async () => {
  copy.mockResolvedValue(true);
  render(<AnalysisTools id="time-converter" />);
  change('Timestamp', '42');
  click('Batch');
  change('Batch timestamps', '0\n\nwrong\n-0.001');
  expect(screen.getByText('2 converted · 1 invalid')).toBeVisible();
  const result = '1970-01-01T00:00:00.000Z\n1969-12-31T23:59:59.999Z';
  expect(screen.getByLabelText('Batch results')).toHaveValue(result);
  click(/^Line 3/);
  const input = screen.getByLabelText('Batch timestamps') as HTMLTextAreaElement;
  expect(input).toHaveFocus();
  expect(input.value.slice(input.selectionStart, input.selectionEnd)).toBe('wrong');
  click('Copy valid results');
  expect(await screen.findByText('Copied')).toBeVisible();
  expect(copy).toHaveBeenCalledWith(result);
  change('Input format', '2');
  change('Output format', '1');
  change('Batch timestamps', '1970-01-01T05:30:00+05:30\n2023-02-29\n1970-01-02');
  expect(button(/^Line 2/)).toHaveTextContent('Invalid date');
  expect(screen.getByLabelText('Batch results')).toHaveValue('0\n86400000');
  click('Single');
  expect(screen.getByLabelText('Timestamp')).toHaveValue('42');
  click('Batch');
  expect(screen.getByLabelText('Batch results')).toHaveValue('0\n86400000');
  change('Output format', '3');
  change('Display time zone', 'Asia/Kolkata');
  expect((screen.getByLabelText('Batch results') as HTMLTextAreaElement).value).toMatch(/05:30:00/);
  click('Clear batch');
  expect(button('Copy valid results')).toBeDisabled();
  expect(screen.queryByRole('list', { name: 'Lines to review' })).toBeNull();
});

it('rejects oversized batches without silently copying a partial result', () => {
  render(<AnalysisTools id="time-converter" />);
  click('Batch');
  change('Batch timestamps', '0\n'.repeat(500));
  expect(screen.getByText('500 converted · 0 invalid')).toBeVisible();
  change('Batch timestamps', '0\n'.repeat(501));
  expect(screen.getByRole('alert')).toHaveTextContent('500 nonblank lines');
  expect(screen.getByLabelText('Batch results')).toHaveValue('');
  expect(button('Copy valid results')).toBeDisabled();
});
