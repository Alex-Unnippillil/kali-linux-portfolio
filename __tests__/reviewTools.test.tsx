import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReviewTools from '../components/apps/toolkit/ReviewTools';

const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('prepares a sample and local image as fresh PNG blobs and releases both previews', async () => {
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  const decode = globalThis.createImageBitmap;
  const close = jest.fn();
  URL.createObjectURL = jest.fn().mockReturnValueOnce('blob:sample').mockReturnValueOnce('blob:copy');
  URL.revokeObjectURL = jest.fn();
  globalThis.createImageBitmap = jest.fn().mockResolvedValue({ width: 24, height: 32, close });
  const encode = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((cb, type) => cb(new Blob(['pixels'], { type })));
  const { unmount } = render(<ReviewTools id="image-privacy" />);
  try {
    expect(await screen.findByText('640 × 360 px')).toBeVisible();
    const file = new File(['demo'], 'sample.jpg', { type: 'image/jpeg' });
    Object.defineProperty(file, 'slice', { value: () => ({
      arrayBuffer: async () => new Uint8Array([255, 216, 255]).buffer,
    }) });
    const field = screen.getByLabelText('Choose a local image');
    fireEvent.change(field, { target: { files: [file] } });
    expect(await screen.findByText('24 × 32 px')).toBeVisible();
    expect(screen.getByText('JPEG')).toBeVisible();
    expect(screen.getByText('4 bytes')).toBeVisible();
    const link = screen.getByRole('link', { name: 'Download clean PNG' });
    expect(link).toHaveAttribute('href', 'blob:copy');
    expect(link).toHaveAttribute('download', 'private-copy.png');
    expect(encode).toHaveBeenLastCalledWith(expect.any(Function), 'image/png');
    expect(close).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:sample');
    fireEvent.change(field, { target: { files: [{ size: 13 * 1024 * 1024, name: 'large.png' }] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('12 MiB');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:copy');
  } finally {
    unmount();
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
    globalThis.createImageBitmap = decode;
    encode.mockRestore();
  }
});

it('exports only filtered inventory rows and provides recovery from empty results', () => {
  render(<ReviewTools id="component-ledger" />);
  change('License', 'MIT');
  change('Find components', 'RUNTIME');
  expect(screen.getByRole('status')).toHaveTextContent('2 of 8 packages · 1 license');
  const csv = decodeURIComponent(screen.getByRole('link', { name: 'Export CSV' }).getAttribute('href')!.split(',')[1]);
  expect(csv.split('\r\n')).toEqual([
    'Package,Version,License,Use', 'atlas-layout,3.1.0,MIT,Runtime', 'palette-core,4.0.2,MIT,Runtime',
  ]);
  change('Find components', 'no such package');
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  click('Clear filters');
  expect(screen.getByRole('status')).toHaveTextContent('8 of 8 packages');
});

it('distinguishes authentication success from alignment and applies only the failure policy', () => {
  render(<ReviewTools id="mail-auth" />);
  expect(screen.getByRole('status')).toHaveTextContent('DMARC pass');
  change('DKIM result', 'unaligned');
  expect(screen.getByRole('status')).toHaveTextContent('DMARC fail');
  expect(screen.getByRole('status')).toHaveTextContent('quarantine');
  change('DMARC failure policy', 'reject');
  expect(screen.getByRole('status')).toHaveTextContent('rejection');
  change('DMARC failure policy', 'none');
  expect(screen.getByRole('status')).toHaveTextContent('monitoring');
  change('SPF result', 'aligned');
  expect(screen.getByRole('status')).toHaveTextContent('DMARC pass');
});

it('filters journal entries and recomputes the total duration and exit results', () => {
  render(<ReviewTools id="job-journal" />);
  change('Search job history', 'MEDIA-SYNC');
  expect(screen.getByRole('status')).toHaveTextContent('3 runs · 1 failed · 6m 10s total');
  change('Outcome', 'failed');
  expect(screen.getByRole('status')).toHaveTextContent('1 run · 1 failed · 3m 06s total');
  expect(screen.getByRole('cell', { name: '2' })).toBeVisible();
  expect(screen.getByRole('cell', { name: 'Missing input' })).toBeVisible();
  change('Search job history', 'no such job');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  click('Clear filters');
  expect(screen.getByRole('status')).toHaveTextContent('8 runs · 2 failed');
});

it('previews local runs across midnight, handles leap days and rejects invalid spacing', () => {
  const { container } = render(<ReviewTools id="schedule-viewer" />);
  change('Last run in local time', '2028-02-28T23:45');
  change('Interval unit', 'minutes');
  change('Repeat every', '30');
  const dates = () => Array.from(container.querySelectorAll('time'), item => item.dateTime);
  expect(dates()).toHaveLength(5);
  expect(dates()[0]).toEqual(new Date(2028, 1, 29, 0, 15).toISOString());
  click('Weekly');
  expect(dates()[0]).toEqual(new Date(2028, 2, 6, 23, 45).toISOString());
  change('Repeat every', '0');
  expect(screen.getByRole('status')).toHaveTextContent('whole interval');
  expect(dates()).toEqual([]);
  change('Last run in local time', '');
  expect(screen.getByRole('status')).toHaveTextContent('valid local date');
});

it('converts symbolic and octal permission modes and supports keyboard bit changes', async () => {
  const user = userEvent.setup();
  render(<ReviewTools id="mode-inspector" />);
  expect(screen.getByLabelText('Symbolic mode')).toHaveValue('rw-r-----');
  const others = screen.getByRole('checkbox', { name: 'Others read' });
  others.focus();
  await user.keyboard(' ');
  expect(screen.getByLabelText('Octal mode')).toHaveValue('644');
  change('Symbolic mode', 'rwxr-x---');
  expect(screen.getByLabelText('Octal mode')).toHaveValue('750');
  expect(others).not.toBeChecked();
  change('Octal mode', '889');
  expect(screen.getByRole('status')).toHaveTextContent('last valid mode');
  change('Octal mode', '000');
  expect(screen.getByLabelText('Symbolic mode')).toHaveValue('---------');
  expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0);
});

it('groups numeric gaps without expanding large ranges and distinguishes duplicates from missing IDs', () => {
  render(<ReviewTools id="event-gaps" />);
  change('Event IDs', '6, 9  0006\n1, 1000000000');
  expect(screen.getByText('2–5, 7–8, 10–999999999')).toBeVisible();
  expect(screen.getByText('6 × 2')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('5 entries · 4 unique · 999999996 missing');
  change('Event IDs', '1 2.5');
  expect(screen.getByRole('status')).toHaveTextContent('Item 2');
  change('Event IDs', '1 '.repeat(4001));
  expect(screen.getByRole('status')).toHaveTextContent('4,000 events');
  change('Event IDs', '1'.repeat(80001));
  expect(screen.getByRole('status')).toHaveTextContent('80,000 characters');
  click('Clear');
  expect(screen.getByRole('status')).toHaveTextContent('Enter event IDs');
  change('Event IDs', '0 1 2 3');
  expect(screen.getByText('No gaps')).toBeVisible();
  expect(screen.getByText('No repeats')).toBeVisible();
});

it('requires all active sign-in checks and reports the unmet conditions together', () => {
  render(<ReviewTools id="access-policy" />);
  expect(screen.getByRole('status')).toHaveTextContent('Deny access');
  fireEvent.click(screen.getByLabelText('Device managed'));
  expect(screen.getByRole('status')).toHaveTextContent('Allow access');
  change('Assigned role', '0');
  fireEvent.click(screen.getByLabelText('MFA completed'));
  expect(screen.getByRole('status')).toHaveTextContent('Role below Contributor · MFA incomplete');
  fireEvent.click(screen.getByLabelText('Require MFA'));
  expect(screen.getByRole('status')).toHaveTextContent('Deny access');
  change('Minimum role', '0');
  expect(screen.getByRole('status')).toHaveTextContent('Allow access');
});

it('imports nested CycloneDX entries and neutralizes spreadsheet formulas in every CSV column', () => {
  render(<ReviewTools id="component-ledger" />);
  click('Import CycloneDX');
  change('CycloneDX JSON', JSON.stringify({
    bomFormat: 'CycloneDX', components: [{
      name: '\t =SUM(1,2)', version: '+12', type: '@app',
      licenses: [{ license: { id: '-MIT' } }, { license: { name: 'Community "A"' } }],
      components: [{ name: 'icons', licenses: [{ expression: 'MIT OR ISC' }] }],
    }],
  }));
  click('Import components');
  expect(screen.getByRole('status')).toHaveTextContent('2 of 2 packages');
  expect(screen.getByRole('cell', { name: 'icons' })).toBeVisible();
  change('License', '-MIT');
  expect(screen.getByRole('status')).toHaveTextContent('1 of 2 packages');
  const csv = decodeURIComponent(screen.getByRole('link', { name: 'Export CSV' }).getAttribute('href')!.split(',')[1]);
  expect(csv).toContain('"\'=SUM(1,2)",\'+12,"\'-MIT / Community ""A""",\'@app');
  expect(csv).not.toContain('icons');
  click('Use sample');
  expect(screen.getByRole('status')).toHaveTextContent('8 of 8 packages');
});

it('checks document shape, component limits and field types without replacing the last good data', async () => {
  render(<ReviewTools id="component-ledger" />);
  click('Import CycloneDX');
  const file = new File([JSON.stringify({ bomFormat: 'CycloneDX', components: [{ name: 'canvas' }] })], 'input.json');
  fireEvent.change(screen.getByLabelText('CycloneDX file'), { target: { files: [file] } });
  expect(await screen.findByText('canvas')).toBeVisible();
  click('Import CycloneDX');
  for (const invalid of [
    { bomFormat: 'SPDX', components: [{ name: 'wrong' }] },
    { bomFormat: 'CycloneDX', components: [{ name: 12 }] },
    { bomFormat: 'CycloneDX', components: Array(501).fill({ name: 'large' }) },
  ]) {
    change('CycloneDX JSON', JSON.stringify(invalid));
    click('Import components');
    expect(screen.getByRole('alert')).toHaveTextContent('unchanged');
    expect(screen.getByText('canvas')).toBeVisible();
  }
  fireEvent.change(screen.getByLabelText('CycloneDX file'), { target: { files: [{ size: 1048577 }] } });
  expect(screen.getByRole('alert')).toHaveTextContent('1 MiB');
});

it('summarizes journal lines without exposing original messages, unit names or command fields', () => {
  render(<ReviewTools id="job-journal" />);
  click('Import journal');
  const lines = [
    { _SYSTEMD_UNIT: 'private-a', PRIORITY: '4', MESSAGE: 'private-message', __REALTIME_TIMESTAMP: '1000000' },
    { _SYSTEMD_UNIT: 'private-a', PRIORITY: 3, _CMDLINE: 'private-command', __REALTIME_TIMESTAMP: '2000000' },
    { UNIT: 'private-b', PRIORITY: '6' },
  ].map(row => JSON.stringify(row)).join('\n');
  change('Journal JSON lines', lines);
  click('Summarize events');
  expect(screen.getByRole('status')).toHaveTextContent('3 events · 1 error · 1 warning');
  expect(screen.getByText('1970-01-01 00:00:02')).toBeVisible();
  expect(document.body.textContent).not.toContain('private-');
  expect(screen.getByText('Unit 02')).toBeVisible();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Units with errors' }));
  expect(screen.queryByText('Unit 02')).not.toBeInTheDocument();
  expect(screen.getByText('Unit 01')).toBeVisible();
  click('Use sample');
  expect(screen.getByRole('status')).toHaveTextContent('8 runs');
});

it('redacts journal parse errors, clears raw text and caps the number of records', async () => {
  render(<ReviewTools id="job-journal" />);
  click('Import journal');
  change('Journal JSON lines', '{"UNIT":"alpha"}\n{"MESSAGE":"private-detail"');
  click('Summarize events');
  expect(screen.getByRole('alert')).toHaveTextContent('Line 2');
  expect(screen.getByLabelText('Journal JSON lines')).toHaveValue('');
  expect(document.body.textContent).not.toContain('private-detail');
  change('Journal JSON lines', '{"UNIT":"a","PRIORITY":"9"}');
  click('Summarize events');
  expect(screen.getByRole('alert')).toHaveTextContent('priority from 0 to 7');
  change('Journal JSON lines', '{"UNIT":"a"}\n'.repeat(2001));
  click('Summarize events');
  expect(screen.getByRole('alert')).toHaveTextContent('2,000');
  const file = new File(['{"UNIT":"a","PRIORITY":"3"}'], 'private-name.jsonl');
  fireEvent.change(screen.getByLabelText('Journal file'), { target: { files: [file] } });
  expect(await screen.findByText('Unit 01')).toBeVisible();
  expect(document.body.textContent).not.toContain('private-name');
});

it('retains the bits when switching between file and directory interpretation', async () => {
  const user = userEvent.setup();
  render(<ReviewTools id="mode-inspector" />);
  expect(screen.getByText('Read contents · Edit contents')).toBeVisible();
  click('Directory');
  expect(screen.getByRole('status')).toHaveTextContent('Directory · 640 · drw-r-----');
  expect(screen.getByText('List names · Write needs traversal')).toBeVisible();
  const traverse = screen.getByRole('checkbox', { name: 'Owner traverse' });
  await user.click(traverse.closest('label')!);
  expect(screen.getByText('List names · Traverse · Change entries')).toBeVisible();
  expect(screen.getByLabelText('Octal mode')).toHaveValue('740');
  click('File');
  expect(screen.getByRole('checkbox', { name: 'Owner execute' })).toBeChecked();
  expect(screen.getByRole('status')).toHaveTextContent('File · 740 · -rwxr-----');
});
