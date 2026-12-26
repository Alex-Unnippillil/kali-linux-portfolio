import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PluginManager from '../components/apps/plugin-manager';

describe('PluginManager', () => {
  beforeEach(() => {
    localStorage.clear();
    window.confirm = jest.fn(() => true);
    (global as any).URL.createObjectURL = jest.fn(() => 'blob:mock');
    (global as any).URL.revokeObjectURL = jest.fn();

    class MockWorker {
      onmessage: ((e: { data: any }) => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(_url: string) {
        setTimeout(() => {
          this.onmessage && this.onmessage({ data: 'content' });
        }, 0);
      }
      postMessage() {}
      terminate() {}
    }
    (global as any).Worker = MockWorker;

    (global as any).fetch = jest.fn((url: string) => {
      if (url === '/api/plugins') {
        return Promise.resolve({
          json: () =>
            Promise.resolve([
              {
                id: 'demo',
                file: 'demo.json',
                sandbox: 'worker',
                size: 128,
                description: 'Demo plugin that echoes content.',
              },
            ]),
        });
      }
      if (url === '/api/plugins/demo.json') {
        return Promise.resolve({
          json: () =>
            Promise.resolve({
              id: 'demo',
              sandbox: 'worker',
              code: "self.postMessage('content');",
            }),
        });
      }
      return Promise.reject(new Error('unknown url'));
    });
  });

  test('keeps the reviewed demo available without the API and never runs cached code', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error('Offline'));
    localStorage.setItem('installedPlugins', JSON.stringify({ demo: { id: 'demo', code: 'untrusted' } }));
    render(<PluginManager />);
    expect(await screen.findByText('Using the bundled catalog.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Run demo' }));
    await waitFor(() => expect(localStorage.getItem('lastPluginRun')).toContain('content'));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  test('a worker startup failure preserves the previous result and exports its contents', async () => {
    localStorage.setItem('installedPlugins', JSON.stringify({ demo: { id: 'demo' } }));
    render(<PluginManager />);
    const run = await screen.findByRole('button', { name: 'Run demo' });
    fireEvent.click(run);
    expect(await screen.findByText('content')).toBeVisible();
    const saved = localStorage.getItem('lastPluginRun');
    const worker = jest.spyOn(global, 'Worker').mockImplementation(() => { throw new Error('blocked'); });
    const anchor = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      fireEvent.click(run);
      expect(screen.getByRole('alert')).toHaveTextContent('Failed run · demo');
      expect(screen.getByText('Last successful run: demo')).toBeVisible();
      expect(localStorage.getItem('lastPluginRun')).toBe(saved);
      fireEvent.click(screen.getByText('Export CSV'));
      const blob = (URL.createObjectURL as jest.Mock).mock.calls[0][0];
      const reader = new FileReader();
      const output = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
      reader.readAsText(blob);
      expect(await output).toBe('result\n"content"');
    } finally {
      worker.mockRestore();
      anchor.mockRestore();
    }
  });

  test('installs plugin from catalog and shows metadata', async () => {
    render(<PluginManager />);
    expect(await screen.findByText(/Sandbox: Worker/i)).toBeInTheDocument();
    expect(screen.getByText(/128 B/)).toBeInTheDocument();
    const listItem = screen.getByText('demo').closest('li');
    expect(listItem).toHaveAttribute(
      'title',
      'Demo plugin that echoes content.'
    );
    const button = await screen.findByText('Install');
    fireEvent.click(button);
    await waitFor(() =>
      expect(localStorage.getItem('installedPlugins')).toContain('sandbox')
    );
    expect(button.textContent).toBe('Installed');
  });

  test('persists last plugin run and exports CSV', async () => {
    const { unmount } = render(<PluginManager />);
    const installBtn = await screen.findByText('Install');
    fireEvent.click(installBtn);
    await waitFor(() =>
      expect(localStorage.getItem('installedPlugins')).toContain('demo')
    );
    const runBtn = await screen.findByText('Run');
    fireEvent.click(runBtn);
    await waitFor(() =>
      expect(localStorage.getItem('lastPluginRun')).toContain('content')
    );
    unmount();
    (global as any).URL.createObjectURL = jest.fn(() => 'blob:csv');
    (global as any).URL.revokeObjectURL = jest.fn();
    render(<PluginManager />);
    expect(await screen.findByText(/Last Run: demo/)).toBeInTheDocument();
    expect(screen.getByText(/Export CSV/)).toBeInTheDocument();
    const exportBtn = screen.getByText('Export CSV');
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('demo.csv');
        expect(this.href).toBe('blob:csv');
      });
    try {
      fireEvent.click(exportBtn);
      expect(URL.createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/csv' }));
      expect(click).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:csv');
    } finally {
      click.mockRestore();
    }
  });

  test('uninstalls plugin, reverts actions, and clears stale last run state', async () => {
    render(<PluginManager />);

    const installBtn = await screen.findByText('Install');
    fireEvent.click(installBtn);

    const runBtn = await screen.findByRole('button', { name: 'Run demo' });
    expect(runBtn).toBeEnabled();
    fireEvent.click(runBtn);

    await waitFor(() =>
      expect(localStorage.getItem('lastPluginRun')).toContain('demo')
    );
    expect(await screen.findByText(/Last Run: demo/)).toBeInTheDocument();

    const uninstallBtn = await screen.findByRole('button', {
      name: 'Uninstall demo',
    });
    fireEvent.click(uninstallBtn);

    expect(window.confirm).toHaveBeenCalledWith(
      'Uninstall demo? This removes it from your installed list.'
    );
    await waitFor(() =>
      expect(localStorage.getItem('installedPlugins')).not.toContain('demo')
    );
    expect(localStorage.getItem('lastPluginRun')).toBeNull();
    expect(screen.queryByText(/Last Run: demo/)).not.toBeInTheDocument();

    const restoredInstallBtn = await screen.findByText('Install');
    expect(restoredInstallBtn).toBeEnabled();
    expect(screen.getByRole('button', { name: /Run demo \(install required\)/i })).toBeDisabled();
  });
});
