import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useOPFS from '../../hooks/useOPFS';

type CameraStatus = 'idle' | 'loading' | 'streaming' | 'error';
type CaptureMode = 'photo' | 'video';
type EffectMode =
  | 'none'
  | 'noir'
  | 'night-vision'
  | 'vhs'
  | 'pixelate'
  | 'cyberpunk'
  | 'glitch'
  | 'warm'
  | 'cool'
  | 'comic'
  | 'soft-glow'
  | 'face-focus';
type TimerOption = 0 | 3 | 10;

type CaptureItem = {
  id: string;
  name: string;
  type: 'photo' | 'video';
  url: string;
  persisted: boolean;
  createdAt: string;
};

type MappedError = {
  title: string;
  hint: string;
};

type VideoTrackCaps = {
  zoom?: { min?: number; max?: number; step?: number };
  torch?: boolean;
};

const EFFECT_OPTIONS: Array<{ value: EffectMode; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'noir', label: 'Noir' },
  { value: 'night-vision', label: 'Night Vision' },
  { value: 'vhs', label: 'VHS' },
  { value: 'pixelate', label: 'Pixelate' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'glitch', label: 'Glitch' },
  { value: 'warm', label: 'Warm Portrait' },
  { value: 'cool', label: 'Cool Tone' },
  { value: 'comic', label: 'Comic Ink' },
  { value: 'soft-glow', label: 'Soft Glow' },
  { value: 'face-focus', label: 'Face Focus (simulated)' },
];

const EFFECT_DETAILS: Record<EffectMode, string> = {
  none: 'Clean camera output with no effect.',
  noir: 'High-contrast black-and-white look.',
  'night-vision': 'Green-tinted low-light simulation with grain.',
  vhs: 'Retro tape scanline and timestamp treatment.',
  pixelate: 'Blocky low-resolution mosaic effect.',
  cyberpunk: 'Neon-heavy magenta/cyan color grading.',
  glitch: 'Intermittent digital slice shift artifact.',
  warm: 'Portrait-style warmer skin tones and gentle contrast.',
  cool: 'Cooler blue cinematic grading.',
  comic: 'Edge-enhanced comic-book style.',
  'soft-glow': 'Diffused highlight bloom for a dreamy finish.',
  'face-focus': 'Simulated face spotlight with a soft vignette.',
};

const mapDomError = (err: unknown): MappedError => {
  if (!(err instanceof DOMException)) {
    return { title: 'Camera failed to start.', hint: 'Please retry and verify your browser has camera access.' };
  }

  const table: Record<string, MappedError> = {
    NotAllowedError: {
      title: 'Permission denied.',
      hint: 'Use “Start Camera” and allow camera access in your browser prompt.',
    },
    NotFoundError: {
      title: 'No camera found.',
      hint: 'Connect a camera and try again.',
    },
    NotReadableError: {
      title: 'Camera is busy.',
      hint: 'Close other apps using the camera and retry.',
    },
    OverconstrainedError: {
      title: 'Requested camera settings are unsupported.',
      hint: 'Switch camera source or reset controls like zoom.',
    },
    AbortError: {
      title: 'Camera startup was interrupted.',
      hint: 'Try starting the camera again.',
    },
  };

  return table[err.name] || { title: 'Unable to access camera.', hint: 'Check browser permissions and hardware.' };
};

const formatDateStamp = (date: Date) => {
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(
    date.getMinutes(),
  )}${pad(date.getSeconds())}`;
};

const CameraApp = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const requestIdRef = useRef(0);
  const mounted = useRef(true);
  const galleryRevision = useRef(0);
  const pixelBuffer = useRef<HTMLCanvasElement | null>(null);
  const effectsStream = useRef<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const persistedUrlRef = useRef<string[]>([]);
  const sessionUrlRef = useRef<string[]>([]);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [mode, setMode] = useState<CaptureMode>('photo');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const [isPreviewMirrored, setPreviewMirrored] = useState(true);
  const [mirrorSelfieCapture, setMirrorSelfieCapture] = useState(false);
  const [timerOption, setTimerOption] = useState<TimerOption>(0);
  const [countdown, setCountdown] = useState(0);
  const [sessionCaptures, setSessionCaptures] = useState<CaptureItem[]>([]);
  const [savedCaptures, setSavedCaptures] = useState<CaptureItem[]>([]);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [effect, setEffect] = useState<EffectMode>('none');
  const [showGrid, setShowGrid] = useState(false);
  const [trackCaps, setTrackCaps] = useState<VideoTrackCaps>({});
  const [zoom, setZoom] = useState<number | null>(null);
  const [torch, setTorch] = useState(false);
  const [cameraPermissionState, setCameraPermissionState] = useState<PermissionState | 'unknown'>('unknown');

  const hasMediaSupport = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const hasMediaRecorder = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined';
  const hasImageCapture = typeof window !== 'undefined' && typeof (window as any).ImageCapture !== 'undefined';

  const { supported: opfsSupported, getDir, listFiles, writeFile, deleteFile } = useOPFS();

  const stopTracks = useCallback((target: MediaStream | null) => {
    if (!target) return;
    target.getTracks().forEach((track) => track.stop());
  }, []);

  const stopStream = useCallback(() => {
    requestIdRef.current += 1;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    setCountdown(0);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    effectsStream.current?.getVideoTracks().forEach((track) => track.stop());
    effectsStream.current = null;
    stopTracks(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    // Reset the backing canvas so the last live frame is gone when sharing stops.
    if (previewCanvasRef.current) previewCanvasRef.current.width = 0;
    setStatus('idle');
  }, [stopTracks]);

  useEffect(() => {
    if (status !== 'streaming') return;
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const disconnected = () => {
      stopStream();
      setError('The camera disconnected. Reconnect it or choose another source, then start again.');
    };
    if (track.readyState === 'ended') {
      disconnected();
      return;
    }
    track.addEventListener?.('ended', disconnected);
    return () => track.removeEventListener?.('ended', disconnected);
  }, [status, stopStream]);

  const loadDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const available = await navigator.mediaDevices.enumerateDevices();
      if (mounted.current) setDevices(available.filter(({ kind, deviceId }) => kind === 'videoinput' && deviceId));
    } catch {
      setLiveMessage('Camera selection is unavailable. Using the default source.');
    }
  }, []);

  const loadPersistedFiles = useCallback(async () => {
    if (!opfsSupported) {
      setSavedCaptures([]);
      return;
    }
    const revision = ++galleryRevision.current;
    try {
      const dir = await getDir('Media/Camera', { create: true });
      if (!dir || !mounted.current) return;
      const handles = await listFiles(dir);
      const files = await Promise.all(handles.map((handle) => handle.getFile()));
      if (!mounted.current || revision !== galleryRevision.current) return;
      persistedUrlRef.current.forEach((url) => URL.revokeObjectURL(url));
      const captures: CaptureItem[] = files.sort((a, b) => b.lastModified - a.lastModified).map((file) => ({
        id: `persisted-${file.name}`,
        name: file.name,
        type: file.type.startsWith('video/') || /\.(webm|mp4)$/i.test(file.name) ? 'video' : 'photo',
        url: URL.createObjectURL(file),
        persisted: true,
        createdAt: new Date(file.lastModified).toISOString(),
      }));
      persistedUrlRef.current = captures.map(({ url }) => url);
      setSavedCaptures(captures);
    } catch {
      if (mounted.current) setError('Could not refresh the local camera gallery.');
    }
  }, [getDir, listFiles, opfsSupported]);

  const applyTrackCapabilities = useCallback((activeStream: MediaStream | null) => {
    const videoTrack = activeStream?.getVideoTracks()[0];
    if (!videoTrack) {
      setTrackCaps({});
      setZoom(null);
      setTorch(false);
      return;
    }
    const capabilities = ((videoTrack as MediaStreamTrack & { getCapabilities?: () => VideoTrackCaps }).getCapabilities?.() ||
      {}) as VideoTrackCaps;
    setTrackCaps(capabilities);

    const settings = videoTrack.getSettings() as MediaTrackSettings & { zoom?: number; torch?: boolean };
    if (typeof settings.zoom === 'number') {
      setZoom(settings.zoom);
    } else if (capabilities.zoom?.min !== undefined) {
      setZoom(capabilities.zoom.min);
    }

    setTorch(Boolean(settings.torch));
  }, []);

  const startStream = useCallback(
    async (deviceId?: string) => {
      if (!hasMediaSupport) {
        setStatus('error');
        setError('Camera APIs are not available in this browser.');
        return;
      }

      const requestId = ++requestIdRef.current;
      setStatus('loading');
      setError(null);

      try {
        const constraints: MediaStreamConstraints = {
          video: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: deviceId ? undefined : { ideal: 'environment' },
          },
          audio: mode === 'video' && audioEnabled,
        };

        const newStream = await navigator.mediaDevices.getUserMedia(constraints);

        if (requestId !== requestIdRef.current) {
          stopTracks(newStream);
          return;
        }

        stopTracks(streamRef.current);
        streamRef.current = newStream;

        if (videoRef.current) {
          videoRef.current.srcObject = newStream;
          await videoRef.current.play();
        }

        if (requestId !== requestIdRef.current) return;
        applyTrackCapabilities(newStream);
        setSelectedDevice(newStream.getVideoTracks()[0]?.getSettings().deviceId ?? '');
        await loadDevices();
        if (requestId !== requestIdRef.current) return;
        setStatus('streaming');
        setLiveMessage('Camera is live.');
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        stopStream();
        const mapped = mapDomError(err);
        setStatus('error');
        setError(`${mapped.title} ${mapped.hint}`);
      }
    },
    [applyTrackCapabilities, audioEnabled, hasMediaSupport, loadDevices, mode, stopStream, stopTracks],
  );

  const applyTrackSettings = useCallback(async () => {
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (!videoTrack) return;
    const constraints: MediaTrackConstraints & { zoom?: number; torch?: boolean } = {};
    if (trackCaps.zoom && zoom !== null) {
      constraints.zoom = zoom;
    }
    if (trackCaps.torch) {
      constraints.torch = torch;
    }
    if (Object.keys(constraints).length > 0) {
      try {
        await (videoTrack as MediaStreamTrack & { applyConstraints: (c: MediaTrackConstraints) => Promise<void> }).applyConstraints(
          { advanced: [constraints] },
        );
      } catch {
        setLiveMessage('Some camera controls are unsupported on this device.');
      }
    }
  }, [torch, trackCaps.torch, trackCaps.zoom, zoom]);

  useEffect(() => {
    void applyTrackSettings();
  }, [applyTrackSettings]);

  const drawEffectFrame = useCallback(
    (context: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number, now: number, mirror: boolean) => {
      context.save();
      context.clearRect(0, 0, width, height);
      if (mirror) {
        context.translate(width, 0);
        context.scale(-1, 1);
      }

      let filter = 'none';
      if (effect === 'noir') filter = 'grayscale(100%) contrast(180%)';
      if (effect === 'night-vision') filter = 'grayscale(70%) contrast(135%) saturate(120%)';
      if (effect === 'vhs') filter = 'contrast(115%) saturate(85%) blur(0.6px)';
      if (effect === 'cyberpunk') filter = 'saturate(175%) hue-rotate(310deg) contrast(120%)';
      if (effect === 'warm') filter = 'sepia(22%) saturate(125%) contrast(108%)';
      if (effect === 'cool') filter = 'hue-rotate(185deg) saturate(105%) contrast(108%)';
      if (effect === 'comic') filter = 'contrast(165%) saturate(118%)';
      if (effect === 'soft-glow') filter = 'brightness(106%) contrast(105%) saturate(108%) blur(0.8px)';
      if (effect === 'face-focus') filter = 'contrast(110%) saturate(112%)';
      context.filter = filter;

      if (effect === 'pixelate') {
        const pixel = 8;
        const temp = pixelBuffer.current ??= document.createElement('canvas');
        const w = Math.max(1, Math.floor(width / pixel));
        const h = Math.max(1, Math.floor(height / pixel));
        if (temp.width !== w) temp.width = w;
        if (temp.height !== h) temp.height = h;
        const tctx = temp.getContext('2d');
        if (tctx) {
          tctx.drawImage(source, 0, 0, temp.width, temp.height);
          context.imageSmoothingEnabled = false;
          context.drawImage(temp, 0, 0, temp.width, temp.height, 0, 0, width, height);
          context.restore();
          return;
        }
      } else {
        context.drawImage(source, 0, 0, width, height);
      }

      if (effect === 'night-vision') {
        context.fillStyle = 'rgba(10, 255, 70, 0.15)';
        context.fillRect(0, 0, width, height);
        for (let i = 0; i < 40; i += 1) {
          const x = Math.random() * width;
          const y = Math.random() * height;
          context.fillStyle = `rgba(140,255,180,${Math.random() * 0.08})`;
          context.fillRect(x, y, 2, 2);
        }
        const gradient = context.createRadialGradient(width / 2, height / 2, width * 0.1, width / 2, height / 2, width * 0.7);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
      }

      if (effect === 'vhs') {
        context.fillStyle = 'rgba(255,255,255,0.08)';
        for (let y = 0; y < height; y += 4) {
          context.fillRect(0, y, width, 1);
        }
        context.fillStyle = 'rgba(255,255,255,0.4)';
        context.font = '12px monospace';
        context.fillText(new Date().toLocaleString(), 8, height - 12);
      }

      if (effect === 'glitch' && now % 1200 < 200) {
        const sliceHeight = Math.max(8, Math.floor(height * 0.08));
        const y = Math.floor((now % height) / 1.8);
        const shift = Math.floor(Math.sin(now / 40) * 18);
        context.drawImage(context.canvas, 0, y, width, sliceHeight, shift, y, width, sliceHeight);
      }

      if (effect === 'comic') {
        context.globalCompositeOperation = 'multiply';
        context.fillStyle = 'rgba(0, 0, 0, 0.09)';
        for (let y = 0; y < height; y += 6) {
          context.fillRect(0, y, width, 1);
        }
        context.globalCompositeOperation = 'source-over';
      }

      if (effect === 'face-focus') {
        const centerX = width / 2;
        const centerY = height / 2;
        const focus = context.createRadialGradient(centerX, centerY, width * 0.08, centerX, centerY, width * 0.62);
        focus.addColorStop(0, 'rgba(255, 240, 225, 0)');
        focus.addColorStop(1, 'rgba(10, 10, 20, 0.42)');
        context.fillStyle = focus;
        context.fillRect(0, 0, width, height);
      }

      context.restore();
    },
    [effect],
  );

  useEffect(() => {
    if (status !== 'streaming') return;
    const loop = () => {
      if (status === 'streaming' && videoRef.current && previewCanvasRef.current) {
        const video = videoRef.current;
        const canvas = previewCanvasRef.current;
        const width = video.videoWidth || 1280;
        const height = video.videoHeight || 720;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const context = canvas.getContext('2d');
        if (context) {
          drawEffectFrame(context, video, width, height, performance.now(), isPreviewMirrored);
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [drawEffectFrame, isPreviewMirrored, status]);

  const persistCapture = useCallback(
    async (filename: string, blob: Blob) => {
      if (!opfsSupported) return false;
      const dir = await getDir('Media/Camera', { create: true });
      if (!dir) return false;
      const wrote = await writeFile(filename, blob, dir);
      if (!wrote) return false;
      await loadPersistedFiles();
      return true;
    },
    [getDir, loadPersistedFiles, opfsSupported, writeFile],
  );

  const addSessionCapture = useCallback(
    (capture: Omit<CaptureItem, 'id' | 'persisted'>) => {
      setSessionCaptures((previous) => [{ ...capture, id: `session-${Date.now()}-${Math.random()}`, persisted: false }, ...previous]);
    },
    [],
  );

  const capturePhotoBlob = useCallback(async (): Promise<Blob | null> => {
    const stream = streamRef.current;
    const video = videoRef.current;
    if (!stream || !video) return null;

    const videoTrack = stream.getVideoTracks()[0];

    if (effect === 'none' && !mirrorSelfieCapture && hasImageCapture && videoTrack) {
      try {
        const imageCapture = new (window as any).ImageCapture(videoTrack);
        const blob = await imageCapture.takePhoto();
        return blob;
      } catch {
        // fall through to canvas.
      }
    }

    const canvas = captureCanvasRef.current || document.createElement('canvas');
    captureCanvasRef.current = canvas;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    drawEffectFrame(context, video, width, height, performance.now(), mirrorSelfieCapture);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }, [drawEffectFrame, effect, hasImageCapture, mirrorSelfieCapture]);

  const completePhotoCapture = useCallback(async () => {
    const blob = await capturePhotoBlob().catch(() => null);
    if (!mounted.current) return;
    if (!blob) {
      setError('Could not take a photo. Try starting the camera again.');
      return;
    }
    const stamp = formatDateStamp(new Date());
    const ext = blob.type === 'image/jpeg' ? 'jpg' : 'png';
    const name = `IMG_${stamp}_${String(Date.now() % 1000).padStart(3, '0')}.${ext}`;
    const persisted = await persistCapture(name, blob);
    if (!mounted.current) return;

    if (!persisted) {
      const url = URL.createObjectURL(blob);
      sessionUrlRef.current.push(url);
      addSessionCapture({
        name,
        type: 'photo',
        url,
        createdAt: new Date().toISOString(),
      });
      setLiveMessage('Photo captured for this session. Use Download to save locally.');
      return;
    }

    setLiveMessage('Photo saved to Files > Media/Camera.');
  }, [addSessionCapture, capturePhotoBlob, persistCapture]);

  const cancelCountdown = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(0);
    setLiveMessage('Countdown canceled.');
  }, []);

  const handleCapturePhoto = useCallback(async () => {
    if (status !== 'streaming' || timerRef.current) return;
    if (timerOption === 0) {
      await completePhotoCapture();
      return;
    }

    setCountdown(timerOption);
    setLiveMessage(`Capture in ${timerOption} seconds.`);
    const deadline = Date.now() + timerOption * 1000;
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = null;
        void completePhotoCapture();
      } else {
        setLiveMessage(`Capture in ${remaining} ${remaining === 1 ? 'second' : 'seconds'}.`);
      }
    }, 1000);
  }, [completePhotoCapture, status, timerOption]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'paused') {
      recorder.resume();
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  const startRecording = useCallback(() => {
    if (!hasMediaRecorder || !streamRef.current || isRecording) return;

    let targetStream = streamRef.current;
    let recorder: MediaRecorder;
    try {
      const mimeType = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find(
        (mime) => MediaRecorder.isTypeSupported?.(mime),
      );
      if (previewCanvasRef.current?.captureStream) {
        const rendered = previewCanvasRef.current.captureStream(30);
        effectsStream.current = rendered;
        if (audioEnabled) {
          streamRef.current.getAudioTracks().forEach((track) => rendered.addTrack(track));
        }
        targetStream = rendered;
      }
      recorder = new MediaRecorder(targetStream, mimeType ? { mimeType } : undefined);
    } catch {
      effectsStream.current?.getVideoTracks().forEach((track) => track.stop());
      effectsStream.current = null;
      setError('This browser cannot record the selected stream.');
      return;
    }
    recorderChunksRef.current = [];
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        recorderChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      effectsStream.current?.getVideoTracks().forEach((track) => track.stop());
      effectsStream.current = null;
      mediaRecorderRef.current = null;
      if (!mounted.current) return;
      const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || 'video/webm' });
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const stamp = formatDateStamp(new Date());
      const name = `VID_${stamp}_${String(Date.now() % 1000).padStart(3, '0')}.${ext}`;
      void persistCapture(name, blob).then((persisted) => {
        if (!mounted.current) return;
        if (persisted) {
          setLiveMessage('Recording saved to Files > Media/Camera.');
          return;
        }

        const url = URL.createObjectURL(blob);
        sessionUrlRef.current.push(url);
        addSessionCapture({
          name,
          type: 'video',
          url,
          createdAt: new Date().toISOString(),
        });
        setLiveMessage('Recording kept for this session. Use Download to save locally.');
      });
      setIsRecording(false);
      setIsPaused(false);
    };

    try {
      recorder.start();
    } catch {
      effectsStream.current?.getVideoTracks().forEach((track) => track.stop());
      effectsStream.current = null;
      setError('Could not start recording. Check camera access and try again.');
      return;
    }
    mediaRecorderRef.current = recorder;
    setIsRecording(true);
    setIsPaused(false);
    setLiveMessage('Recording started.');
  }, [addSessionCapture, audioEnabled, hasMediaRecorder, isRecording, persistCapture]);

  const togglePause = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      recorder.pause();
      setIsPaused(true);
      setLiveMessage('Recording paused.');
      return;
    }
    if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      setIsPaused(false);
      setLiveMessage('Recording resumed.');
    }
  }, []);

  const startCameraFromAction = useCallback(async () => {
    await startStream(selectedDevice);
  }, [startStream, selectedDevice]);

  const handleDelete = useCallback(
    async (capture: CaptureItem) => {
      if (!capture.persisted) {
        URL.revokeObjectURL(capture.url);
        sessionUrlRef.current = sessionUrlRef.current.filter((url) => url !== capture.url);
        setSessionCaptures((prev) => prev.filter((item) => item.id !== capture.id));
        return;
      }
      const dir = await getDir('Media/Camera', { create: true });
      if (!dir || !(await deleteFile(capture.name, dir))) {
        setError('Could not delete this capture. Try again from Files.');
        return;
      }
      await loadPersistedFiles();
    },
    [deleteFile, getDir, loadPersistedFiles],
  );

  useEffect(() => {
    void loadPersistedFiles();
  }, [loadPersistedFiles]);

  useEffect(() => {
    const onDeviceChange = () => {
      void loadDevices();
    };

    navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
    };
  }, [loadDevices]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return;

    let mounted = true;
    let permissionStatus: PermissionStatus | null = null;

    const syncPermissionState = async () => {
      try {
        permissionStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
        if (!mounted) return;

        const nextState = permissionStatus.state;
        setCameraPermissionState(nextState);

        permissionStatus.onchange = () => {
          const currentState = permissionStatus?.state ?? 'prompt';
          setCameraPermissionState(currentState);
          if (currentState === 'granted') {
            setError(null);
            setLiveMessage('Camera permission granted. Start camera to connect.');
            void loadDevices();
          }
        };
      } catch {
        setCameraPermissionState('unknown');
      }
    };

    void syncPermissionState();

    return () => {
      mounted = false;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, [loadDevices]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      galleryRevision.current += 1;
      stopStream();
      [...sessionUrlRef.current, ...persistedUrlRef.current].forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stopStream]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (countdown > 0) cancelCountdown();
      else if (isRecording) stopRecording();
      else if (status === 'streaming' || status === 'loading') stopStream();
      else return;
      event.stopPropagation();
      return;
    }
    if ((event.target as HTMLElement).closest('input, select, textarea, [contenteditable]')) return;
    if (event.key === ' ' && mode === 'photo' && status === 'streaming'
      && !(event.target as HTMLElement).closest('button, a')) {
      event.preventDefault();
      void handleCapturePhoto();
    }
    if (event.key.toLowerCase() === 'r' && mode === 'video' && status === 'streaming') {
      event.preventDefault();
      if (isRecording) stopRecording();
      else startRecording();
    }
  };

  const allCaptures = useMemo(() => [...sessionCaptures, ...savedCaptures], [savedCaptures, sessionCaptures]);

  const videoUnavailableMessage = hasMediaRecorder ? null : 'Video mode is unavailable in this browser (MediaRecorder missing).';

  const openInFiles = () => {
    window.dispatchEvent(new CustomEvent('open-app', { detail: { id: 'files', path: 'Media/Camera' } }));
  };

  const canPause = !!mediaRecorderRef.current && typeof mediaRecorderRef.current.pause === 'function';

  return (
    <div className="flex h-full w-full flex-col overflow-auto bg-slate-950 text-slate-100 accent-sky-400 [&_button]:min-h-9 [&_button:disabled]:opacity-50 [&_button:disabled]:cursor-not-allowed [&_button:focus-visible]:outline-sky-400 [&_button:enabled:hover]:brightness-125" onKeyDown={onKeyDown}>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>

      <div className="mx-auto flex h-full w-full max-w-6xl flex-1 flex-col p-2">
        <section className="mx-auto flex h-full w-full max-w-5xl flex-1 rounded-xl border border-slate-700 bg-slate-900">
          <div className="flex h-full w-full flex-col">
            <div className="flex flex-wrap gap-2 items-center justify-between border-b border-slate-700 bg-slate-900 rounded-t-xl px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <button
                  aria-label="Start camera"
                  className="rounded-md bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-black disabled:opacity-60"
                  onClick={() => void startCameraFromAction()}
                  disabled={status === 'loading' || status === 'streaming' || !hasMediaSupport}
                >
                  Start Camera
                </button>
                <button aria-label="Stop camera" className="rounded-md bg-slate-700 px-3 py-1.5 text-sm text-slate-100" onClick={stopStream} disabled={status !== 'streaming' && status !== 'loading'}>
                  Stop
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-slate-100">
                {hasMediaRecorder && (['photo', 'video'] as const).map((choice) => (
                  <button key={choice} disabled={isRecording || countdown > 0 || status === 'loading'}
                    aria-pressed={mode === choice}
                    className="rounded px-2 py-1.5 aria-pressed:bg-sky-300 aria-pressed:text-slate-950 disabled:opacity-50"
                    onClick={() => {
                      if (mode === choice) return;
                      if (audioEnabled) stopStream();
                      setMode(choice);
                    }}>
                    {choice === 'photo' ? 'Photo' : 'Video'}
                  </button>
                ))}
                <button className="rounded bg-slate-700 px-2 py-1.5 aria-expanded:bg-sky-700" aria-expanded={optionsOpen}
                  onClick={() => setOptionsOpen((open) => !open)}>Options</button>
                {status === 'streaming' && <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-xs font-semibold text-black">Live</span>}
              </div>
            </div>

            {optionsOpen && (
              <div className="flex flex-wrap items-center gap-3 bg-slate-800 p-3 text-sm text-slate-100">
                {mode === 'photo' ? (
                  <>
                    <label>Timer <select aria-label="Timer" className="rounded bg-slate-700 p-1" value={timerOption}
                      disabled={countdown > 0} onChange={(e) => setTimerOption(Number(e.target.value) as TimerOption)}>
                      <option value="0">Off</option><option value="3">3 seconds</option><option value="10">10 seconds</option>
                    </select></label>
                    <label><input aria-label="Mirror photo" type="checkbox" checked={mirrorSelfieCapture} onChange={(e) => setMirrorSelfieCapture(e.target.checked)} /> Mirror photo</label>
                  </>
                ) : (
                  <label><input aria-label="Microphone" type="checkbox" disabled={isRecording || status === 'loading'}
                    checked={audioEnabled} onChange={(e) => {
                      stopStream();
                      setAudioEnabled(e.target.checked);
                    }} /> Microphone (restart camera after changing)</label>
                )}
                <label><input aria-label="Mirror preview" type="checkbox" checked={isPreviewMirrored} onChange={(e) => setPreviewMirrored(e.target.checked)} /> Mirror preview</label>
                <label><input aria-label="Grid" type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid</label>
                {devices.length > 1 && (
                  <select aria-label="Camera source" className="max-w-full rounded bg-slate-700 p-1" value={selectedDevice}
                    disabled={isRecording || status === 'loading' || countdown > 0}
                    onChange={(e) => {
                      setSelectedDevice(e.target.value);
                      if (status === 'streaming') void startStream(e.target.value);
                    }}>
                    {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
                  </select>
                )}
                {status === 'streaming' && trackCaps.torch && (
                  <label><input aria-label="Torch" type="checkbox" checked={torch} onChange={(e) => setTorch(e.target.checked)} /> Torch</label>
                )}
                {status === 'streaming' && trackCaps.zoom && zoom !== null && (
                  <label>Zoom <input aria-label="Zoom" type="range" {...trackCaps.zoom} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
                )}
              </div>
            )}
            {!hasMediaSupport && <p role="status" className="bg-amber-50 p-2 text-amber-900">Camera access is unavailable in this browser.</p>}
            <div className="relative min-h-40 flex-1 overflow-hidden bg-slate-950 p-2">
              <div className="relative h-full w-full overflow-hidden rounded-lg border border-black/25 bg-black">
                <video ref={videoRef} playsInline autoPlay muted aria-label="Camera source feed" className="hidden" />
                <canvas ref={previewCanvasRef} aria-label="Camera preview" tabIndex={0} className="h-full w-full object-contain" />
                {status !== 'streaming' && <p className="absolute inset-0 grid place-items-center p-2 text-center text-sm text-slate-300">
                  {status === 'loading' ? 'Waiting for camera permission…' : 'Camera off'}
                </p>}
                {showGrid && status === 'streaming' && <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-y-0 inset-x-1/3 border-x border-white/60" />
                  <div className="absolute inset-x-0 inset-y-1/3 border-y border-white/60" />
                </div>}
                {countdown > 0 && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/45">
                    <span className="text-6xl font-bold text-white">{countdown}</span>
                    <button className="rounded bg-red-500 px-4 py-1 text-sm font-semibold text-black" onClick={cancelCountdown}>
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            {error && <div role="alert" className="border-t border-red-500/40 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
            {cameraPermissionState === 'denied' && (
              <div className="border-t border-amber-400/60 bg-amber-50 px-4 py-2 text-xs text-amber-900">
                Camera access is blocked in browser/site settings. Allow camera access, then click “Start Camera”.
              </div>
            )}
            {videoUnavailableMessage && <div className="border-t border-yellow-500/60 bg-yellow-50 px-4 py-2 text-xs text-yellow-900">{videoUnavailableMessage}</div>}

            {status === 'streaming' && (
              <p className="bg-slate-900 px-3 py-2 text-center text-xs text-sky-200">
                {mode === 'photo' ? 'Space to shoot from the preview' : 'R to start or stop recording'} · Esc to cancel or stop
              </p>
            )}
            <div className="flex flex-wrap gap-2 border-t border-slate-700 bg-slate-900 rounded-b-xl p-2">
              <aside className="order-3 min-w-0 flex-[1_1_14rem] rounded-md border border-black/10 bg-slate-800 p-2">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-100">Recent shots</p>
                  <button className="rounded border border-black/15 bg-slate-700 px-2 py-1 text-[11px] text-slate-100 hover:bg-sky-700" onClick={openInFiles}>
                    Open Files
                  </button>
                </div>
                <div className="flex gap-2 overflow-x-auto">
                  {allCaptures.length === 0 && <p className="col-span-full text-xs text-slate-300">No captures yet.</p>}
                  {allCaptures.map((item) => (
                    <div key={item.id} className="relative h-20 w-28 shrink-0 overflow-hidden rounded border border-black/25 bg-black/70">
                      {item.type === 'photo' ? (
                        <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                      ) : (
                        <video src={item.url} aria-label={item.name} className="h-full w-full object-cover" />
                      )}
                      <a
                        className="absolute bottom-0 left-0 bg-black/85 px-1 py-1 text-xs text-white"
                        href={item.url}
                        download={item.name}
                      >
                        Save
                      </a>
                      <button className="absolute bottom-0 right-0 bg-red-900 px-1 py-1 text-xs text-white"
                        aria-label={`Delete ${item.name}`} onClick={() => {
                          if (window.confirm(`Delete ${item.name}?`)) void handleDelete(item);
                        }}>Delete</button>
                    </div>
                  ))}
                </div>
              </aside>

              <div className="order-1 flex items-center justify-center rounded-md border border-black/10 bg-slate-800 p-1.5 lg:order-2 lg:h-24">
                {mode === 'photo' ? (
                  <button
                    className="h-16 w-16 rounded-full border-4 border-red-200 bg-red-500 text-sm font-semibold text-white shadow"
                    onClick={() => void handleCapturePhoto()}
                    disabled={status !== 'streaming' || countdown > 0}
                  >
                    Shoot
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      className="rounded-full bg-red-500 px-5 py-2 font-semibold text-white disabled:opacity-50"
                      aria-label={isRecording ? 'Stop recording' : 'Record'}
                      onClick={isRecording ? stopRecording : startRecording}
                      disabled={status !== 'streaming' || !hasMediaRecorder}
                    >
                      {isRecording ? 'Stop' : 'Record'}
                    </button>
                    <button className="rounded-full bg-slate-800 px-4 py-2 text-slate-100 disabled:opacity-50" disabled={!isRecording || !canPause} onClick={togglePause}>
                      {isPaused ? 'Resume' : 'Pause'}
                    </button>
                  </div>
                )}
              </div>

              <div className="order-2 min-w-0 flex-[1_1_12rem] rounded-md border border-black/15 bg-slate-800 p-2 text-sm">
                <div className="rounded bg-slate-700 px-2 py-1 text-right font-semibold text-slate-100">Effects</div>
                <div className="mt-2 grid gap-1 text-slate-100">
                  <label className="flex flex-col gap-1">
                    <select aria-label="Effects" className="max-w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5" value={effect} onChange={(event) => setEffect(event.target.value as EffectMode)}>
                      {EFFECT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-slate-300">{EFFECT_DETAILS[effect]}</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default CameraApp;

export const displayCamera = () => <CameraApp />;
