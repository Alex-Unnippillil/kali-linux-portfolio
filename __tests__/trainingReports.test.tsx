import Nikto from '../components/apps/nikto';
import Nessus from '../components/apps/nessus';
import OpenVAS from '../components/apps/openvas';
import SecurityTools from '../components/apps/security-tools';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => [] } as unknown as Response);
});
afterEach(() => { jest.restoreAllMocks(); });

it('clears a combined empty Nessus filter while preserving the loaded sample', async () => {
  render(<Nessus />);
  click('Start offline demo');
  click('Load sample report');
  change('Filter by severity', 'High');
  change('Filter by host', 'server1.example.com');
  change('Search findings', 'absent');
  expect(await screen.findByText('Showing 0 of 4 findings')).toBeVisible();
  click('Clear filters');
  expect(await screen.findByText('Showing 4 of 4 findings')).toBeVisible();
  expect(screen.getByLabelText('Filter by severity')).toHaveValue('All');
  expect(screen.getByLabelText('Filter by host')).toHaveValue('All');
  expect(screen.getByLabelText('Search findings')).toHaveValue('');
});

it('combines the OpenVAS risk cell, severity and visible count in one summary', async () => {
  render(<OpenVAS />);
  click(/1 findings with low likelihood and low impact/);
  click('High');
  expect(await screen.findByText('low likelihood · low impact · High severity · 0 of 2 findings')).toBeVisible();
  click('All');
  expect(await screen.findByText('low likelihood · low impact · All severities · 1 of 2 findings')).toBeVisible();
});

it('counts fixture groups and clears search without opening other tools', async () => {
  render(<SecurityTools />);
  click('Enter Lab');
  click('Enable');
  change('Search tools', '1');
  expect(screen.getByText('Zeek · 1')).toBeVisible();
  expect(screen.getByText('Suricata · 1')).toBeVisible();
  click('Clear search');
  expect(screen.getByLabelText('Search tools')).toHaveValue('');
  expect(screen.getByText('Zeek Logs')).toBeVisible();
});

it('exports just the visible rows of the bundled Nikto report to CSV', async () => {
  jest.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => [
    { path: '/a', finding: 'Notice', severity: 'Low' },
    { path: '/b', finding: 'Review', severity: 'High' },
  ] } as unknown as Response);
  const previous = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const create = jest.fn((_blob: Blob) => 'blob:report');
  URL.createObjectURL = create;
  URL.revokeObjectURL = jest.fn();
  jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    render(<Nikto />);
    await waitFor(() => expect(button('Use sample for CSV')).toBeEnabled());
    click('Use sample for CSV');
    change('Filter severity', 'High');
    expect(screen.getByText(/CSV includes 1 of 2 sample/)).toBeVisible();
    expect(screen.getByText(/HTML includes all 2/)).toBeVisible();
    click('Export CSV');
    const data = await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(create.mock.calls[0][0]);
    });
    expect(data.split('\n')).toEqual(['"Host","Path","Severity"', '"Sample","/b","High"']);
  } finally {
    URL.createObjectURL = previous.create;
    URL.revokeObjectURL = previous.revoke;
  }
});
