import React from 'react';
import { render, fireEvent, screen, waitFor, act } from '@testing-library/react';
import OpenVASApp, { normalizeFinding } from '../components/apps/openvas';

describe('OpenVASApp', () => {
  const originalWorker = global.Worker;
  const originalFlag = process.env.NEXT_PUBLIC_REPORT_API;
  beforeEach(() => {
    // Exercise the synchronous parser in environments without Web Workers.
    Reflect.deleteProperty(global, 'Worker');
    process.env.NEXT_PUBLIC_REPORT_API = 'true';
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve('scan complete'),
      })
    ) as any;

    const notificationMock: any = jest.fn();
    (notificationMock as any).permission = 'granted';
    // @ts-ignore
    global.Notification = notificationMock;

    // @ts-ignore
    global.URL.createObjectURL = jest.fn(() => 'blob:summary');
    // @ts-ignore
    global.URL.revokeObjectURL = jest.fn();
    localStorage.clear();
  });

  afterEach(() => {
    global.Worker = originalWorker;
    if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_REPORT_API;
    else process.env.NEXT_PUBLIC_REPORT_API = originalFlag;
    jest.resetAllMocks();
    localStorage.clear();
  });

  it('includes group and profile in scan request', async () => {
    render(<OpenVASApp />);
    fireEvent.change(
      screen.getByPlaceholderText('Target (e.g. 192.168.1.1)'),
      { target: { value: '1.2.3.4' } }
    );
    fireEvent.change(
      screen.getByPlaceholderText('Group (e.g. Servers)'),
      { target: { value: 'servers' } }
    );
    fireEvent.click(screen.getByRole('tab', { name: 'HIPAA' }));
    fireEvent.click(screen.getByText('Scan'));
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(fetch).toHaveBeenCalledWith(
      '/api/openvas?target=1.2.3.4&group=servers&profile=HIPAA', { signal: expect.any(AbortSignal) }
    );
  });

  it('triggers notification on scan completion', async () => {
    render(<OpenVASApp />);
    fireEvent.change(
      screen.getByPlaceholderText('Target (e.g. 192.168.1.1)'),
      { target: { value: '1.2.3.4' } }
    );
    fireEvent.click(screen.getByText('Scan'));
    await waitFor(() =>
      expect(Notification).toHaveBeenCalledWith('OpenVAS Scan Complete', {
        body: expect.any(String),
      })
    );
  });

  it('triggers notification on scan failure', async () => {
    (fetch as jest.Mock).mockImplementationOnce(() =>
      Promise.reject(new Error('fail'))
    );
    render(<OpenVASApp />);
    fireEvent.change(
      screen.getByPlaceholderText('Target (e.g. 192.168.1.1)'),
      { target: { value: '1.2.3.4' } }
    );
    fireEvent.click(screen.getByText('Scan'));
    await waitFor(() =>
      expect(Notification).toHaveBeenCalledWith('OpenVAS Scan Failed', {
        body: 'fail',
      })
    );
  });

  it('displays sample policy settings', () => {
    render(<OpenVASApp />);
    expect(screen.getByText('Policy Settings')).toBeInTheDocument();
    expect(screen.getByText('PCI DSS')).toBeInTheDocument();
  });

  it('allows saving and loading a custom policy', () => {
    render(<OpenVASApp />);
    fireEvent.change(screen.getByLabelText('Policy Name'), {
      target: { value: 'Custom Policy' },
    });
    fireEvent.click(screen.getByText('Save Policy'));
    fireEvent.change(screen.getByLabelText('Policy Name'), {
      target: { value: 'Modified' },
    });
    fireEvent.click(screen.getByText('Load Policy'));
    expect(screen.getByLabelText('Policy Name')).toHaveValue('Custom Policy');
  });

  it('opens issue detail panel with remediation info', () => {
    render(<OpenVASApp />);
    fireEvent.click(screen.getByText('Outdated banner exposes software version'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Remediation/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('saves session and resumes pending scan', async () => {
    const resolvers: Function[] = [];
    global.fetch = jest.fn(
      () =>
        new Promise((resolve) => {
          resolvers.push(() =>
            resolve({ ok: true, text: () => Promise.resolve('scan complete') })
          );
        })
    ) as any;

    const { unmount } = render(<OpenVASApp />);
    fireEvent.change(
      screen.getByPlaceholderText('Target (e.g. 192.168.1.1)'),
      { target: { value: '1.2.3.4' } }
    );
    fireEvent.click(screen.getByText('Scan'));
    expect(localStorage.getItem('openvas/session')).toBeTruthy();

    unmount();
    render(<OpenVASApp />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/openvas?target=1.2.3.4&group=&profile=PCI', { signal: expect.any(AbortSignal) }
    );

    await act(async () => {
      resolvers.forEach((r) => r());
    });
  });

  it('shows the load demo report control and loads fixture output', () => {
    render(<OpenVASApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Load demo report' }));
    expect(screen.getByText('Title: Apache 2.4.49 Path Traversal')).toBeInTheDocument();
    expect(screen.getByDisplayValue('192.168.56.10')).toBeInTheDocument();
  });

  it('uses a fixed local report when APIs are disabled and updates the chosen profile', async () => {
    process.env.NEXT_PUBLIC_REPORT_API = 'false';
    render(<OpenVASApp />);
    expect(screen.getByText('Scan')).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'HIPAA' }));
    expect(screen.getByLabelText('Policy Name')).toHaveValue('HIPAA');
    fireEvent.change(screen.getByLabelText('Scan target'), { target: { value: 'lab label' } });
    fireEvent.click(screen.getByText('Scan'));
    expect(await screen.findByText('Report ready. 4 findings.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem('openvas/session')).toBeNull();
  });

  it('aborts a pending request and ignores a stale response', async () => {
    let complete!: (data: unknown) => void;
    (fetch as jest.Mock).mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    render(<OpenVASApp />);
    fireEvent.change(screen.getByLabelText('Scan target'), { target: { value: 'training' } });
    fireEvent.click(screen.getByText('Scan'));
    const signal = (fetch as jest.Mock).mock.calls[0][1].signal;
    fireEvent.click(screen.getByText('Cancel'));
    expect(signal.aborted).toBe(true);
    await act(async () => complete({ ok: true, text: async () => 'old response' }));
    expect(screen.getByText('Canceled.')).toBeInTheDocument();
    expect(screen.queryByText('old response')).not.toBeInTheDocument();
    expect(localStorage.getItem('openvas/session')).toBeNull();
  });

  it('normalizes findings without cvss and epss safely', () => {
    expect(() =>
      normalizeFinding({
        id: 'f-1',
        severity: 'high',
        impact: 'high',
        likelihood: 'medium',
        description: 'No scoring data',
      })
    ).not.toThrow();
    expect(
      normalizeFinding({
        id: 'f-1',
        severity: 'high',
        impact: 'high',
        likelihood: 'medium',
        description: 'No scoring data',
      })
    ).toEqual({
      id: 'f-1',
      severity: 'high',
      impact: 'high',
      likelihood: 'medium',
      description: 'No scoring data',
    });
  });
});
