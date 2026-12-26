import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Autopsy from '../components/apps/autopsy';

describe('Autopsy plugins and timeline', () => {
  afterEach(() => jest.restoreAllMocks());
  beforeEach(() => {
    const context = document.createElement('canvas').getContext('2d')!;
    context.strokeRect = jest.fn();
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    (global as any).fetch = jest.fn((url: string) => {
      if (url === '/plugin-marketplace.json') {
        return Promise.resolve({
          json: () =>
            Promise.resolve([{ id: 'hash', name: 'Hash Analyzer' }]),
        });
      }
      if (url === '/autopsy-demo.json') {
        return Promise.resolve({
          json: () =>
            Promise.resolve({
              artifacts: [
                {
                  name: 'resume.docx',
                  type: 'Document',
                  description: '',
                  size: 123,
                  plugin: 'metadata',
                  timestamp: '2023-01-01T00:00:00Z',
                },
                {
                  name: 'system.log',
                  type: 'Log',
                  description: '',
                  size: 456,
                  plugin: 'metadata',
                  timestamp: '2023-01-02T00:00:00Z',
                },
              ],
            }),
        });
      }
      return Promise.resolve({ json: () => Promise.resolve([]) });
    });
    class FileReaderMock {
      onload: ((e: any) => void) | null = null;
      readAsArrayBuffer() {
        const buffer = new ArrayBuffer(20);
        this.onload && this.onload({ target: { result: buffer } });
      }
    }
    // @ts-ignore
    global.FileReader = FileReaderMock;
  });

  it('centers the last sample event on the scrubber, zoom controls and canvas', async () => {
    jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    render(<Autopsy />);
    fireEvent.change(screen.getByPlaceholderText('Case name'), { target: { value: 'Training case' } });
    fireEvent.click(screen.getByText('Create Case'));
    const scrubber = await screen.findByLabelText('Timeline scrub bar');
    const canvas = screen.getByLabelText('File event timeline');
    const viewport = canvas.parentElement!.parentElement!;
    fireEvent.change(scrubber, { target: { value: '4' } });
    const details = screen.getByText(/Registry key modified ·/).textContent;
    expect(viewport.scrollLeft).toBe(504);
    fireEvent.click(screen.getByLabelText('Zoom in'));
    expect(viewport.scrollLeft).toBe(1004);
    fireEvent.click(screen.getByLabelText('Zoom out'));
    expect(viewport.scrollLeft).toBe(504);
    expect(scrubber).toHaveValue('4');
    expect(screen.getByText(/Registry key modified ·/).textContent).toBe(details);
    fireEvent.click(canvas, { clientX: 154 });
    expect(scrubber).toHaveValue('1');
    expect(viewport.scrollLeft).toBe(154);
  });

  it('loads plugins from marketplace', async () => {
    render(<Autopsy />);
    fireEvent.change(screen.getByPlaceholderText('Case name'), {
      target: { value: 'Demo' },
    });
    fireEvent.click(screen.getByText('Create Case'));
    await screen.findByText('Hash Analyzer');
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'hash' } });
    await waitFor(() =>
      expect((selects[0] as HTMLSelectElement).value).toBe('hash')
    );
  });

  it('filters artifacts by type', async () => {
    render(<Autopsy />);
    fireEvent.change(screen.getByPlaceholderText('Case name'), {
      target: { value: 'Demo' },
    });
    fireEvent.click(screen.getByText('Create Case'));
    await screen.findByLabelText('Filter by type');
    expect(screen.getByText('resume.docx')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by type'), {
      target: { value: 'Log' },
    });
    expect(screen.queryByText('resume.docx')).toBeNull();
    expect(screen.getByText('system.log')).toBeInTheDocument();
  });
});
