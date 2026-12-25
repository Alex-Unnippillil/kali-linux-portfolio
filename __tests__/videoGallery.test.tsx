import { fireEvent, render, screen } from '@testing-library/react';
import VideoGallery, { getStaticProps } from '../pages/video-gallery';

let mockAllowNetwork = false;
jest.mock('../hooks/useSettings', () => ({ useSettings: () => ({ allowNetwork: mockAllowNetwork }) }));

const originalFetch = global.fetch;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const originalEnv = process.env;
const request = jest.fn();

beforeEach(() => {
  mockAllowNetwork = false;
  global.fetch = request.mockReset();
  URL.createObjectURL = jest.fn(file => `blob:${file.name}`);
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  process.env = originalEnv;
  global.fetch = originalFetch;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

function select(name: string, type = 'video/webm') {
  const file = new File(['sample'], name, { type });
  fireEvent.change(screen.getByLabelText('Preview local video'), { target: { files: [file] } });
}

it('does not expose credentials or call the server during a static export', async () => {
  process.env = { ...originalEnv, NEXT_PUBLIC_STATIC_EXPORT: 'true', YOUTUBE_API_KEY: 'test-only' };
  const { props } = await getStaticProps();
  expect(props).toEqual({ configured: false });
  mockAllowNetwork = true;
  render(<VideoGallery {...props} />);
  expect(screen.getByText(/unavailable in this build/i)).toBeVisible();
  expect(request).not.toHaveBeenCalled();
});

it('previews without network access and releases object URLs on change, close and unmount', () => {
  const { unmount, container } = render(<VideoGallery configured />);
  expect(screen.getByText(/enable network access/i)).toBeVisible();
  select('one');
  expect(container.querySelector('video')).toHaveAttribute('src', 'blob:one');
  select('two');
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:one');
  fireEvent.click(screen.getByRole('button', { name: 'Close video' }));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:two');
  expect(container.querySelector('video')).toBeNull();
  select('three');
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:three');
  expect(request).not.toHaveBeenCalled();
});

it('reports unsupported files and playback errors', () => {
  const { container } = render(<VideoGallery configured={false} />);
  select('non-video', 'text/plain');
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a video');
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  select('broken');
  fireEvent.error(container.querySelector('video')!);
  expect(screen.getByRole('alert')).toHaveTextContent('could not be played');
});

it('retries a failed channel request through the API and filters returned videos', async () => {
  mockAllowNetwork = true;
  request.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
    ok: true,
    json: async () => ({ items: [{ videoId: 'a0123456789', title: 'Tutorial' }] }),
  });
  const { rerender } = render(<VideoGallery configured />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(request).toHaveBeenCalledWith('/api/youtube/playlist-items?playlistId=UUVuVDVmnoVuCS27U5rRsI_g',
    expect.objectContaining({ signal: expect.any(AbortSignal) }));
  const search = await screen.findByRole('searchbox');
  fireEvent.change(search, { target: { value: 'other' } });
  expect(screen.getByRole('status')).toHaveTextContent('No matching');
  fireEvent.change(search, { target: { value: 'TUTOR' } });
  fireEvent.click(screen.getByRole('button', { name: 'Tutorial' }));
  expect(screen.getByTitle('Tutorial')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/a0123456789');
  mockAllowNetwork = false;
  rerender(<VideoGallery configured />);
  expect(screen.queryByTitle('Tutorial')).toBeNull();
  expect(request.mock.calls[1][1].signal.aborted).toBe(true);
});
