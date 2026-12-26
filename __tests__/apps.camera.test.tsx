import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CameraApp from '../components/apps/camera';
import useOPFS from '../hooks/useOPFS';

jest.mock('../hooks/useOPFS');

const mockedUseOPFS = useOPFS as jest.MockedFunction<typeof useOPFS>;

const trackStop = jest.fn();
const mediaTrack = {
  stop: trackStop,
  getSettings: () => ({ deviceId: 'cam-1' }),
  getCapabilities: () => ({}),
  applyConstraints: jest.fn(() => Promise.resolve()),
} as unknown as MediaStreamTrack;

const audioTrack = { stop: jest.fn() } as unknown as MediaStreamTrack;

const mockStream = {
  getTracks: () => [mediaTrack, audioTrack],
  getVideoTracks: () => [mediaTrack],
  getAudioTracks: () => [audioTrack],
} as unknown as MediaStream;

const getUserMedia = jest.fn(() => Promise.resolve(mockStream));
const enumerateDevices = jest.fn(() => Promise.resolve([{ deviceId: 'cam-1', kind: 'videoinput', label: 'Front', groupId: 'g1', toJSON: () => ({}) }] as MediaDeviceInfo[]));
const addMediaListener = jest.fn();
const removeMediaListener = jest.fn();

const createObjectURL = jest.fn(() => 'blob:test-url');
const revokeObjectURL = jest.fn();

class MockMediaRecorder {
  static isTypeSupported = jest.fn(() => true);
  state: RecordingState = 'inactive';
  mimeType = 'video/webm';
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['clip']) } as BlobEvent);
    this.onstop?.();
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
}

const startCamera = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /start camera/i }));
  });
  await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
};

describe('Camera app', () => {
  beforeAll(() => {
    HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve());
  });

  beforeEach(() => {
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    Object.defineProperty(window, 'MediaRecorder', { value: MockMediaRecorder, configurable: true });

    Object.defineProperty(global, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia,
          enumerateDevices,
          addEventListener: addMediaListener,
          removeEventListener: removeMediaListener,
          ondevicechange: null,
        },
      },
      configurable: true,
    });

    mockedUseOPFS.mockReturnValue({
      supported: true,
      root: null,
      getDir: jest.fn(() => Promise.resolve({} as FileSystemDirectoryHandle)),
      readFile: jest.fn(),
      writeFile: jest.fn(() => Promise.resolve(true)),
      deleteFile: jest.fn(() => Promise.resolve(true)),
      listFiles: jest.fn(() => Promise.resolve([])),
    });

    Object.defineProperty(window.URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(window.URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });

    const context = {
      save: jest.fn(),
      restore: jest.fn(),
      clearRect: jest.fn(),
      translate: jest.fn(),
      scale: jest.fn(),
      drawImage: jest.fn(),
      fillRect: jest.fn(),
      fillText: jest.fn(),
      createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() })),
      imageSmoothingEnabled: true,
      filter: 'none',
      font: '12px monospace',
      fillStyle: '#fff',
      canvas: document.createElement('canvas'),
    } as unknown as CanvasRenderingContext2D;

    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'], { type: 'image/png' })));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    getUserMedia.mockClear();
    enumerateDevices.mockClear();
    trackStop.mockClear();
    addMediaListener.mockClear();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
  });

  it('Start Camera calls getUserMedia once from user action and shows Live state', async () => {
    render(<CameraApp />);
    expect(getUserMedia).not.toHaveBeenCalled();

    await startCamera();

    expect(screen.getByText('Live')).toBeInTheDocument();
  });

  it('does not animate while idle and releases a camera granted after close', async () => {
    let grant!: (value: MediaStream) => void;
    getUserMedia.mockReturnValueOnce(new Promise(resolve => { grant = resolve; }));
    const { unmount } = render(<CameraApp />);
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start camera' }));
    unmount();
    const stop = jest.fn();
    await act(async () => grant({ getTracks: () => [{ stop }] } as unknown as MediaStream));
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('offers one shutter and preserves full photo dimensions when pixelating', async () => {
    const { container } = render(<CameraApp />);
    await startCamera();
    const shutter = screen.getByRole('button', { name: 'Shoot' });
    fireEvent.change(screen.getByLabelText('Effects'), { target: { value: 'pixelate' } });
    const capture = jest.spyOn(HTMLCanvasElement.prototype, 'toBlob');
    await act(async () => { fireEvent.click(shutter); });
    expect(capture.mock.instances.at(-1)).toHaveProperty('width', 1280);
    expect(container.querySelectorAll('select')).toHaveLength(1);
  });

  it('scopes keyboard input and records video with pause and resume', async () => {
    render(<><CameraApp /><input aria-label="Other app" /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Video' }));
    await startCamera();
    fireEvent.keyDown(screen.getByLabelText('Other app'), { key: 'r' });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Stop recording' })); });
    expect(mockedUseOPFS().writeFile).toHaveBeenCalledWith(expect.stringMatching(/^VID_.*\.webm$/), expect.any(Blob), expect.anything());
  });

  it('announces seconds and Escape cancellation without saving a photo', async () => {
    render(<CameraApp />);
    await startCamera();
    jest.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Options' }));
      fireEvent.change(screen.getByLabelText('Timer'), { target: { value: '3' } });
      fireEvent.click(screen.getByRole('button', { name: 'Shoot' }));
      const status = screen.getByText('Capture in 3 seconds.');
      expect(status).toHaveAttribute('role', 'status');
      expect(status).toHaveAttribute('aria-atomic', 'true');
      act(() => jest.advanceTimersByTime(1000));
      expect(status).toHaveTextContent('Capture in 2 seconds.');
      act(() => jest.advanceTimersByTime(1000));
      expect(status).toHaveTextContent('Capture in 1 second.');
      fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Escape' });
      expect(status).toHaveTextContent('Countdown canceled.');
      act(() => jest.advanceTimersByTime(4000));
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
      expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
      expect(mockedUseOPFS().writeFile).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels an optional countdown when the camera stops', async () => {
    render(<CameraApp />);
    await startCamera();
    fireEvent.click(screen.getByRole('button', { name: 'Options' }));
    fireEvent.change(screen.getByLabelText('Timer'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Shoot' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Stop camera' }));
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('stops capturing if the active device disconnects', async () => {
    const target = Object.assign(new EventTarget(), mediaTrack);
    getUserMedia.mockResolvedValueOnce({
      ...mockStream,
      getVideoTracks: () => [target],
    } as MediaStream);
    render(<CameraApp />);
    expect(screen.getByRole('button', { name: 'Stop camera' })).toBeDisabled();
    await startCamera();
    act(() => { target.dispatchEvent(new Event('ended')); });
    expect(screen.getByRole('alert')).toHaveTextContent('camera disconnected');
    expect(screen.getByRole('button', { name: 'Shoot' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeEnabled();
    expect(trackStop).toHaveBeenCalled();
  });

  it('Stop stops tracks', async () => {
    render(<CameraApp />);
    await startCamera();

    fireEvent.click(screen.getByRole('button', { name: /stop camera/i }));
    expect(screen.getByLabelText('Camera preview')).toHaveProperty('width', 0);
    expect(trackStop).toHaveBeenCalled();
  });

  it('Photo capture adds Blob object URL and not base64', async () => {
    mockedUseOPFS.mockReturnValue({
      supported: false,
      root: null,
      getDir: jest.fn(),
      readFile: jest.fn(),
      writeFile: jest.fn(),
      deleteFile: jest.fn(),
      listFiles: jest.fn(() => Promise.resolve([])),
    });

    render(<CameraApp />);
    await startCamera();

    fireEvent.click(screen.getAllByRole('button', { name: /shoot/i })[0]);

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob)));
    const photo = screen.getAllByRole('img')[0];
    expect(photo).toHaveAttribute('src', 'blob:test-url');
    expect(photo.getAttribute('src')).not.toContain('data:image');
    expect(screen.getAllByRole('link', { name: /save|download/i })[0]).toHaveAttribute('download', expect.stringMatching(/^IMG_/));
  });

  it('keeps the simplified compact controls without timer selector', async () => {
    render(<CameraApp />);
    await startCamera();

    expect(screen.queryByLabelText('Timer')).not.toBeInTheDocument();
    expect(screen.getByText('Effects')).toBeInTheDocument();
  });

  it('Video mode is disabled with a clear message if MediaRecorder is missing', async () => {
    Object.defineProperty(window, 'MediaRecorder', { value: undefined, configurable: true });

    render(<CameraApp />);

    expect(await screen.findByText(/video mode is unavailable/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Capture mode')).not.toBeInTheDocument();
    expect(screen.queryByText('Camera source')).not.toBeInTheDocument();
  });

  it('OPFS save path uses getDir(Media/Camera) and writeFile with Blob', async () => {
    const getDir = jest.fn(() => Promise.resolve({} as FileSystemDirectoryHandle));
    const writeFile = jest.fn(() => Promise.resolve(true));

    mockedUseOPFS.mockReturnValue({
      supported: true,
      root: null,
      getDir,
      readFile: jest.fn(),
      writeFile,
      deleteFile: jest.fn(() => Promise.resolve(true)),
      listFiles: jest.fn(() => Promise.resolve([])),
    });

    render(<CameraApp />);
    await startCamera();

    fireEvent.click(screen.getAllByRole('button', { name: /shoot/i })[0]);

    await waitFor(() => expect(getDir).toHaveBeenCalledWith('Media/Camera', { create: true }));
    await waitFor(() => expect(writeFile).toHaveBeenCalledWith(expect.stringMatching(/^IMG_/), expect.any(Blob), expect.anything()));
  });

  it('wires devicechange handler and reacts by refreshing devices', async () => {
    let handler: (() => void) | undefined;
    addMediaListener.mockImplementation((event: string, cb: () => void) => {
      if (event === 'devicechange') handler = cb;
    });

    render(<CameraApp />);

    expect(addMediaListener).toHaveBeenCalledWith('devicechange', expect.any(Function));
    await act(async () => {
      handler?.();
    });

    await waitFor(() => expect(enumerateDevices).toHaveBeenCalled());
  });
});
