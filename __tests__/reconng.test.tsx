import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReconNG from '../components/apps/reconng';

describe('ReconNG app', () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve({ modules: ['Port Scan'] }),
      })
    ) as jest.Mock;
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  it('reads the graph by keyboard and shows only the active workspace connections', async () => {
    const user = userEvent.setup();
    const first = {
      name: 'Library',
      graph: [
        { data: { id: 'a', label: 'Reference desk', type: 'entity' } },
        { data: { id: 'b', label: 'Books', type: 'entity' } },
        { data: { id: 'e', source: 'a', target: 'b', label: 'catalogues' } },
      ],
    };
    const second = {
      name: 'Archive',
      graph: [
        { data: { id: 'c', label: 'Curator', type: 'entity' } },
        { data: { id: 'd', label: 'Photos', type: 'entity' } },
        { data: { id: 'f', source: 'c', target: 'd' } },
      ],
    };
    localStorage.setItem('reconng-workspaces-v1', JSON.stringify([first, second]));
    render(<ReconNG />);
    const summary = await screen.findByText('Graph text view');
    summary.focus();
    await user.keyboard('{Enter}');
    const nodes = screen.getByRole('list', { name: 'Sample nodes' });
    const connections = screen.getByRole('list', { name: 'Sample connections' });
    expect(nodes).toHaveTextContent('Reference desk');
    expect(connections).toHaveTextContent('Reference desk catalogues Books');
    screen.getByRole('button', { name: 'Archive' }).focus();
    await user.keyboard('{Enter}');
    expect(nodes).toHaveTextContent('Photos');
    expect(connections).toHaveTextContent('Curator is linked to Photos');
    expect(connections).not.toHaveTextContent('Books');
  });

  it('stores API keys in localStorage', async () => {
    render(<ReconNG />);
    await userEvent.click(screen.getByText('Settings'));
    const input = screen.getByPlaceholderText('DNS Enumeration API Key');
    await userEvent.type(input, 'abc123');
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('reconng-api-keys') || '{}');
      expect(stored['DNS Enumeration']).toBe('abc123');
    });
  });

  it('hides API keys by default', async () => {
    render(<ReconNG />);
    await userEvent.click(screen.getByText('Settings'));
    const input = screen.getByPlaceholderText('DNS Enumeration API Key');
    expect(input).toHaveAttribute('type', 'password');
  });

  it('loads marketplace modules', async () => {
    render(<ReconNG />);
    await userEvent.click(screen.getByText('Marketplace'));
    expect(await screen.findByText('Port Scan')).toBeInTheDocument();
  });

  it('allows tagging scripts', async () => {
    render(<ReconNG />);
    await userEvent.click(screen.getByText('Marketplace'));
    const input = await screen.findByPlaceholderText('Tag Port Scan');
    await userEvent.type(input, 'network{enter}');
    expect(await screen.findByText('network')).toBeInTheDocument();
    await waitFor(() => {
      const stored = JSON.parse(
        localStorage.getItem('reconng-script-tags') || '{}'
      );
      expect(stored['Port Scan']).toEqual(['network']);
    });
  });

  it('dedupes entities in table', async () => {
    render(<ReconNG />);
    const input = screen.getByPlaceholderText('Target');
    await userEvent.type(input, 'example.com');
    await userEvent.click(screen.getAllByText('Run')[1]);
    await screen.findByText('John Doe');
    await userEvent.click(screen.getAllByText('Run')[1]);
    const rows = screen.getAllByText('example.com');
    expect(rows.length).toBe(1);
  });
});
