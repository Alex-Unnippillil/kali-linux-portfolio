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
