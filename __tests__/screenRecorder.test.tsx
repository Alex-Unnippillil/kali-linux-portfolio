import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ScreenRecorder from '../components/apps/screen-recorder';

const originalDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
const originalRecorder = global.MediaRecorder;
const originalStream = global.MediaStream;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const getDisplayMedia = jest.fn();
const getUserMedia = jest.fn();
const videoTrack = { kind: 'video', stop: jest.fn(), onended: null };
const audioTrack = { kind: 'audio', stop: jest.fn() };

class MockStream {
  constructor(private tracks: typeof videoTrack[] = [videoTrack]) {}
  getTracks() { return this.tracks; }
  getVideoTracks() { return this.tracks.filter(track => track.kind === 'video'); }
  getAudioTracks() { return this.tracks.filter(track => track.kind === 'audio'); }
}

class MockRecorder {
  static isTypeSupported = () => true;
  state = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() { this.state = 'recording'; }
  pause() { this.state = 'paused'; }
  resume() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['silent sample']) });
    this.onstop?.();
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  getDisplayMedia.mockReset().mockResolvedValue(new MockStream());
  getUserMedia.mockReset().mockResolvedValue({ getAudioTracks: () => [audioTrack] });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getDisplayMedia, getUserMedia },
  });
  global.MediaRecorder = MockRecorder as unknown as typeof MediaRecorder;
  global.MediaStream = MockStream as unknown as typeof MediaStream;
  URL.createObjectURL = jest.fn(() => 'blob:recording');
  URL.revokeObjectURL = jest.fn();
});

afterEach(() => {
  global.MediaRecorder = originalRecorder;
  global.MediaStream = originalStream;
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  if (originalDevices) Object.defineProperty(navigator, 'mediaDevices', originalDevices);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
});

const start = () => fireEvent.click(screen.getByRole('button', { name: 'Start Recording' }));
const confirmCapture = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm recording' }));
};

it('waits for confirmation and labels a video-only capture after microphone denial', async () => {
  const record = jest.spyOn(MockRecorder.prototype, 'start');
  getUserMedia.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
  const { unmount } = render(<ScreenRecorder />);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Microphone Off' }));
    start();
    expect(await screen.findByText(/Silent capture/)).toBeVisible();
    expect(screen.getByText(/Microphone unavailable/)).toBeVisible();
    expect(record).not.toHaveBeenCalled();
    await confirmCapture();
    await waitFor(() => expect(screen.getByTitle('Pause')).toBeVisible());
    expect(record).toHaveBeenCalledTimes(1);
    unmount();
    expect(videoTrack.stop).toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  } finally {
    record.mockRestore();
  }
});

it('names both granted audio sources and releases them on cancel', async () => {
  const sharedAudio = { ...videoTrack, kind: 'audio', stop: jest.fn() };
  getDisplayMedia.mockResolvedValueOnce(new MockStream([videoTrack, sharedAudio]));
  render(<ScreenRecorder />);
  fireEvent.click(screen.getByRole('button', { name: 'Microphone Off' }));
  start();
  expect(await screen.findByText('Shared screen audio + Microphone')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel capture' }));
  for (const track of [videoTrack, sharedAudio, audioTrack]) expect(track.stop).toHaveBeenCalled();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByText('Start Recording')).toBeVisible());
});

it('prevents duplicate prompts and stops a display granted after close', async () => {
  let grant!: (stream: MockStream) => void;
  getDisplayMedia.mockReturnValueOnce(new Promise(resolve => { grant = resolve; }));
  const { unmount } = render(<ScreenRecorder />);
  const button = screen.getByRole('button', { name: 'Start Recording' });
  fireEvent.click(button);
  fireEvent.click(button);
  unmount();
  await act(async () => grant(new MockStream()));
  expect(videoTrack.stop).toHaveBeenCalled();
  expect(getDisplayMedia).toHaveBeenCalledTimes(1);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('releases all acquired tracks if recorder creation fails', async () => {
  global.MediaRecorder = class extends MockRecorder {
    constructor() { super(); throw new Error('Media unavailable'); }
  } as unknown as typeof MediaRecorder;
  render(<ScreenRecorder />);
  fireEvent.click(screen.getByRole('button', { name: 'Microphone Off' }));
  start();
  await confirmCapture();
  await screen.findByText(/failed to start/i);
  expect(videoTrack.stop).toHaveBeenCalled();
  expect(audioTrack.stop).toHaveBeenCalled();
});

it('explains a canceled permission prompt and leaves Start available', async () => {
  getDisplayMedia.mockRejectedValueOnce(new DOMException('Cancelled', 'NotAllowedError'));
  render(<ScreenRecorder />);
  expect(screen.getByRole('button', { name: 'Start Recording' })).toBeVisible();
  start();
  expect(await screen.findByText(/screen sharing was canceled or denied/i)).toBeVisible();
  expect(screen.getByRole('alert')).toHaveTextContent(/choose a screen or tab/i);
  expect(screen.getByRole('button', { name: 'Start Recording' })).toBeEnabled();
});

it('does not allocate a playback URL when an active capture closes', async () => {
  const { unmount } = render(<ScreenRecorder />);
  start();
  await confirmCapture();
  await screen.findByTitle('Pause');
  unmount();
  expect(videoTrack.stop).toHaveBeenCalled();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('pauses, resumes, finalizes and releases the local playback URL', async () => {
  render(<ScreenRecorder />);
  start();
  await confirmCapture();
  fireEvent.click(await screen.findByTitle('Pause'));
  fireEvent.click(await screen.findByTitle('Resume'));
  fireEvent.click(await screen.findByTitle('Stop'));
  expect(await screen.findByLabelText('Recorded screen playback')).toHaveAttribute('src', 'blob:recording');
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
  await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:recording'));
});

it('keeps playback available when saving is canceled', async () => {
  const before = Object.getOwnPropertyDescriptor(window, 'showSaveFilePicker');
  const picker = jest.fn().mockRejectedValue(new DOMException('Canceled', 'AbortError'));
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: picker });
  try {
    render(<ScreenRecorder />);
    start();
    await confirmCapture();
    fireEvent.click(await screen.findByTitle('Stop'));
    fireEvent.click(await screen.findByRole('button', { name: /Save as/ }));
    // The confirmation mounts before the playback panel finishes fading in.
    await waitFor(() => expect(screen.getByText(/save canceled/i)).toBeVisible());
    expect(screen.getByLabelText('Recorded screen playback')).toHaveAttribute('src', 'blob:recording');
    expect(picker).toHaveBeenCalledTimes(1);
  } finally {
    if (before) Object.defineProperty(window, 'showSaveFilePicker', before);
    else Reflect.deleteProperty(window, 'showSaveFilePicker');
  }
});
