import arcadeCss from './compactArcade.module.css';
import React, { useRef, useEffect, useState, useCallback } from 'react';
import useCanvasResize from '../../hooks/useCanvasResize';
import useGameControls from './useGameControls';
import usePersistentState from '../../hooks/usePersistentState';
import { useSettings as useGlobalSettings } from '../../hooks/useSettings';
import { SettingsProvider, useSettings as useGameSettings } from './GameSettingsContext';
import useGameLoop from './Games/common/useGameLoop';
import { consumeGameKey, shouldHandleGameKey } from '../../utils/gameInput';
import {
  createInitialState,
  DEFAULT_CONFIG,
  resetBall as resetEngine,
  step as stepEngine,
} from '../../games/pong/engine';

// Basic timing constants so the simulation is consistent across refresh rates
const WIN_POINTS = 5; // points to win a game

// Keep a short wake behind a fast volley for tracking across the court.
const MIN_TRAIL = 3;
const MAX_TRAIL = 6;

// Pong component with spin, adjustable AI and experimental WebRTC multiplayer
const WIDTH = 600;
const HEIGHT = 400;

const PongInner = ({ windowMeta }) => {
  const isFocused = windowMeta?.isFocused ?? true;
  const canvasRef = useCanvasResize(WIDTH, HEIGHT);
  const resetRef = useRef(null);
  const rewindRef = useRef(null);
  const peerRef = useRef(null);
  const channelRef = useRef(null);
  const frameRef = useRef(0);
  const engineStateRef = useRef(null);
  const stateHistoryRef = useRef([]);
  const rallyRef = useRef(0);

  const [scores, setScores] = useState({ player: 0, opponent: 0 });
  const { difficulty, setDifficulty } = useGameSettings();
  const [match, setMatch] = useState({ player: 0, opponent: 0 });
  const [matchWinner, setMatchWinner] = useState(null);
  const [mode, setMode] = useState('cpu'); // 'cpu', 'local', 'online', or 'practice'
  const [localSDP, setLocalSDP] = useState('');
  const [networkNotice, setNetworkNotice] = useState('');
  const [hosting, setHosting] = useState(false);
  const [remoteSDP, setRemoteSDP] = useState('');
  const [connected, setConnected] = useState(false);
  const audioCtxRef = useRef(null);
  const [sound, setSound] = useState(true);
  const [paused, setPaused] = useState(false);
  const stepRef = useRef(null);
  const soundRef = useRef(sound);
  const [rally, setRally] = useState(0);
  const [canRewind, setCanRewind] = useState(false);
  const { pongSpin } = useGlobalSettings();
  const [highScore, setHighScore] = usePersistentState(
    'pong_highscore',
    0,
    (v) => typeof v === 'number',
  );
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [matchHistory, setMatchHistory] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const items = JSON.parse(localStorage.getItem('pongHistory'));
        return Array.isArray(items) ? items.filter((item) => item &&
          Number.isFinite(item.player) && Number.isFinite(item.opponent) &&
          typeof item.winner === 'string') : [];
      } catch {
        return [];
      }
    }
    return [];
  });

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => () => {
    const ctx = audioCtxRef.current;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }, []);

  useEffect(() => {
    rallyRef.current = rally;
  }, [rally]);

  useEffect(() => {
    if (rally > highScore) setHighScore(rally);
  }, [rally, highScore, setHighScore]);

  const playSound = useCallback(
    (freq) => {
      if (!soundRef.current) return;
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
        }
        const ctx = audioCtxRef.current;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.value = 0.1;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      } catch {
        // ignore audio errors
      }
    },
    [],
  );

  const guest = mode === 'online' && connected && !hosting;
  const active = isFocused && !paused && !matchWinner && (mode !== 'online' || connected);
  const controls = useRef(useGameControls(canvasRef, 'pong', { isFocused, enabled: active }));
  useGameLoop((delta) => stepRef.current?.(delta), active, 60);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return undefined;
    const handleTouch = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.height) return;
      controls.current.touchY = null;
      controls.current.touchY2 = null;
      for (let i = 0; i < e.touches.length; i += 1) {
        const t = e.touches[i];
        const x = t.clientX - rect.left;
        const y = (t.clientY - rect.top) * HEIGHT / rect.height;
        if (mode !== 'local' || x < rect.width / 2) controls.current.touchY = y;
        else controls.current.touchY2 = y;
      }
    };
    const endTouch = () => {
      controls.current.touchY = null;
      controls.current.touchY2 = null;
    };
    const movePaddle = (event) => {
      if (event.pointerType === 'touch') return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.height) return;
      const right = mode === 'local' && event.clientX >= rect.left + rect.width / 2;
      endTouch();
      controls.current[right ? 'touchY2' : 'touchY'] =
        (event.clientY - rect.top) * HEIGHT / rect.height;
    };
    const releaseMouse = (event) => {
      if (event.pointerType !== 'touch') endTouch();
    };
    const resumeKeyboard = (event) => {
      if (['ArrowUp', 'ArrowDown'].includes(event.key)) controls.current.touchY = null;
      if (['w', 's'].includes(event.key.toLowerCase())) controls.current.touchY2 = null;
    };
    canvas.addEventListener('pointermove', movePaddle);
    canvas.addEventListener('pointerleave', releaseMouse);
    window.addEventListener('keydown', resumeKeyboard);
    window.addEventListener('blur', endTouch);
    canvas.addEventListener('touchstart', handleTouch);
    canvas.addEventListener('touchmove', handleTouch);
    canvas.addEventListener('touchend', handleTouch);
    canvas.addEventListener('touchcancel', endTouch);
    return () => {
      canvas.removeEventListener('pointermove', movePaddle);
      canvas.removeEventListener('pointerleave', releaseMouse);
      window.removeEventListener('keydown', resumeKeyboard);
      window.removeEventListener('blur', endTouch);
      canvas.removeEventListener('touchstart', handleTouch);
      canvas.removeEventListener('touchmove', handleTouch);
      endTouch();
      canvas.removeEventListener('touchend', handleTouch);
      canvas.removeEventListener('touchcancel', endTouch);
    };
  }, [active, canvasRef, mode]);

  useEffect(() => {
    if (!active && guest && channelRef.current?.readyState === 'open') {
      channelRef.current.send(JSON.stringify({ type: 'input', up: false, down: false }));
    }
  }, [active, guest]);

  // Main game effect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const config = {
      ...DEFAULT_CONFIG,
      WIDTH,
      HEIGHT,
      PRACTICE_SPEED_MULTIPLIER: speedMultiplier,
      spinEnabled: pongSpin,
    };

    const ballTrail = [];
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionQuery.matches;
    const handleMotionChange = (e) => {
      prefersReducedMotion = e.matches;
    };
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', handleMotionChange);
    } else if (motionQuery.addListener) {
      motionQuery.addListener(handleMotionChange);
    }

    const cloneState = (state) => ({
      paddles: {
        left: { ...state.paddles.left },
        right: { ...state.paddles.right },
      },
      ball: { ...state.ball },
      score: { ...state.score },
      rally: state.rally,
      mode: state.mode,
      ai: { ...state.ai },
      rngSeed: state.rngSeed,
    });

    engineStateRef.current = createInitialState(config, 1, mode, difficulty);
    frameRef.current = 0;
    setScores({ player: 0, opponent: 0 });
    setRally(0);

    const remoteKeys = { up: false, down: false, touchY: null };
    const stateHistory = stateHistoryRef.current;
    stateHistory.length = 0;
    const rewindFrames = Math.round(2 * 60);
    let canRewindNow = false;
    let rounds = { player: 0, opponent: 0 };
    let winner = null;
    setMatch(rounds);
    setMatchWinner(null);
    setCanRewind(false);
    let playerScore = 0;
    let oppScore = 0;

    const resetPositions = () => {
      engineStateRef.current.paddles.left.y = config.HEIGHT / 2 - config.PADDLE_HEIGHT / 2;
      engineStateRef.current.paddles.left.vy = 0;
      engineStateRef.current.paddles.right.y = config.HEIGHT / 2 - config.PADDLE_HEIGHT / 2;
      engineStateRef.current.paddles.right.vy = 0;
    };

    resetRef.current = () => {
      engineStateRef.current = createInitialState(config, 1, mode, difficulty);
      frameRef.current = 0;
      playerScore = 0;
      oppScore = 0;
      setScores({ player: 0, opponent: 0 });
      rounds = { player: 0, opponent: 0 };
      winner = null;
      setMatch(rounds);
      setMatchWinner(null);
      setPaused(false);
      ballTrail.length = 0;
      canRewindNow = false;
      setRally(0);
      rallyRef.current = 0;
      stateHistory.length = 0;
      setCanRewind(false);
      saveState();
      draw();
    };

    const saveState = () => {
      stateHistory[frameRef.current % 240] = {
        frame: frameRef.current,
        state: cloneState(engineStateRef.current),
      };
    };

    const loadState = (frame) => {
      const snap = stateHistory[frame % 240];
      if (!snap || snap.frame !== frame) return false;
      engineStateRef.current = cloneState(snap.state);
      playerScore = snap.state.score.left;
      oppScore = snap.state.score.right;
      setScores({ player: playerScore, opponent: oppScore });
      return true;
    };

    const getCanRewind = (frames = rewindFrames) => {
      const target = Math.max(0, frameRef.current - frames);
      if (frameRef.current < frames) return false;
      const snap = stateHistory[target % 240];
      return Boolean(snap && snap.frame === target);
    };

    rewindRef.current = (seconds = 2) => {
      const frames = Math.round(seconds * 60);
      if (frameRef.current < frames) return false;
      const target = Math.max(0, frameRef.current - frames);
      if (!loadState(target)) return false;
      frameRef.current = target;
      ballTrail.length = 0;
      setRally(engineStateRef.current.rally);
      rallyRef.current = engineStateRef.current.rally;
      const nextCanRewind = getCanRewind(frames);
      canRewindNow = nextCanRewind;
      setCanRewind(nextCanRewind);
      draw();
      return true;
    };

    const drawPaddle = (x, y, height, color) => {
      const width = config.PADDLE_WIDTH;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.12;
      ctx.fillRect(x - 5, y - 3, width + 10, height + 6);
      ctx.globalAlpha = 1;
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = '#ffffffbb';
      ctx.fillRect(x + 2, y + 3, width - 4, 3);
      ctx.fillRect(x + 2, y + height - 6, width - 4, 3);
    };

    const draw = () => {
      const state = engineStateRef.current;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      ctx.strokeStyle = '#90caf942';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(WIDTH / 2, HEIGHT / 2, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#90caf967';
      for (let y = 5; y < HEIGHT; y += 20) ctx.fillRect(WIDTH / 2 - 1, y, 2, 10);

      if (!prefersReducedMotion) {
        ctx.fillStyle = '#ffc853';
        for (let i = 0; i < ballTrail.length; i += 1) {
          const t = ballTrail[i];
          const progress = (i + 1) / ballTrail.length;
          ctx.globalAlpha = progress * 0.5;
          ctx.beginPath();
          ctx.arc(t.x, t.y, config.BALL_SIZE * progress, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      drawPaddle(config.PADDLE_WIDTH, state.paddles.left.y, config.PADDLE_HEIGHT, '#67e8f9');
      if (mode !== 'practice') {
        drawPaddle(WIDTH - config.PADDLE_WIDTH * 2, state.paddles.right.y, config.PADDLE_HEIGHT, '#fb7185');
      } else {
        drawPaddle(WIDTH - config.PADDLE_WIDTH, 0, HEIGHT, '#fb7185');
      }

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(state.ball.x, state.ball.y, config.BALL_SIZE, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fefce8';
      ctx.beginPath();
      ctx.arc(state.ball.x - 1, state.ball.y - 1, config.BALL_SIZE * 0.68, 0, Math.PI * 2);
      ctx.fill();
    };

    const handleEvents = (events) => {
      const state = engineStateRef.current;
      events.forEach((ev) => {
        if (ev.type === 'hit') {
          setRally(state.rally);
          playSound(440);
        } else if (ev.type === 'wall') {
          playSound(300);
        } else if (ev.type === 'score') {
          setRally(0);
          playSound(200);
          playerScore = state.score.left;
          oppScore = state.score.right;
          setScores({ player: playerScore, opponent: oppScore });
          if (mode !== 'practice' && (playerScore >= WIN_POINTS || oppScore >= WIN_POINTS)) {
            const playerWon = playerScore > oppScore;
            rounds = {
              player: rounds.player + (playerWon ? 1 : 0),
              opponent: rounds.opponent + (playerWon ? 0 : 1),
            };
            setMatch(rounds);
            if (rounds.player >= 2 || rounds.opponent >= 2) {
              winner = playerWon ? 'Player' : 'Opponent';
              setMatchWinner(winner);
              const result = { ...rounds, winner };
              setMatchHistory((history) => [...history, result]);
            }
            playerScore = 0;
            oppScore = 0;
            engineStateRef.current.score = { left: 0, right: 0 };
            setScores({ player: 0, opponent: 0 });
            resetPositions();
            resetEngine(engineStateRef.current, playerWon ? -1 : 1, config);
          }
        }
      });

      if (state.rally !== rallyRef.current) {
        setRally(state.rally);
        rallyRef.current = state.rally;
      }
    };

    const getInputs = () => {
      const left = {
        up: Boolean(controls.current.keys.ArrowUp || controls.current.joystick.y < -0.5),
        down: Boolean(controls.current.keys.ArrowDown || controls.current.joystick.y > 0.5),
        touchY: controls.current.touchY ?? null,
      };

      if (mode === 'local') {
        return {
          left,
          right: {
            up: controls.current.keys['w'] || controls.current.keys['W'],
            down: controls.current.keys['s'] || controls.current.keys['S'],
            touchY: controls.current.touchY2 ?? null,
          },
        };
      }

      if (mode === 'online') {
        return { left, right: remoteKeys };
      }

      return { left, right: {} };
    };

    const stepSim = (dt) => {
      frameRef.current += 1;
      const events = stepEngine(engineStateRef.current, getInputs(), dt, config);
      if (!prefersReducedMotion) {
        ballTrail.push({ x: engineStateRef.current.ball.x, y: engineStateRef.current.ball.y });
        const speedRatio = Math.min(
          1,
          Math.hypot(engineStateRef.current.ball.vx, engineStateRef.current.ball.vy) /
            (config.MAX_BALL_SPEED * speedMultiplier),
        );
        const maxTrail = Math.round(MIN_TRAIL + (MAX_TRAIL - MIN_TRAIL) * speedRatio);
        while (ballTrail.length > maxTrail) ballTrail.shift();
      }
      if (mode === 'practice') saveState();
      const nextCanRewind = getCanRewind();
      if (nextCanRewind !== canRewindNow) {
        canRewindNow = nextCanRewind;
        setCanRewind(nextCanRewind);
      }
      handleEvents(events);
    };

    // The host owns scoring and physics. Guests send only paddle changes
    // and render host snapshots, so two independent serves cannot diverge.
    const channel = mode === 'online' && connected ? channelRef.current : null;
    let lastInput = '';
    stepRef.current = (delta) => {
      if (guest) {
        const input = JSON.stringify({ type: 'input', ...getInputs().left });
        if (input !== lastInput && channel?.readyState === 'open') {
          channel.send(input);
          lastInput = input;
        }
        return;
      }
      if (winner) return;
      stepSim(delta);
      draw();
      if (channel?.readyState === 'open' && channel.bufferedAmount < 65536) {
        const { paddles, ball, score, rally } = engineStateRef.current;
        channel.send(JSON.stringify({ type: 'frame', paddles, ball, score, rally, rounds, winner }));
      }
    };

    if (channel) channel.onmessage = (event) => {
      if (typeof event.data !== 'string' || event.data.length > 2048) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!guest && msg?.type === 'input') {
        remoteKeys.up = msg.up === true;
        remoteKeys.down = msg.down === true;
        remoteKeys.touchY = Number.isFinite(msg.touchY) ? msg.touchY : null;
      }
      if (guest && msg?.type === 'frame') {
        const { paddles, ball, score, rally, rounds: games } = msg;
        if (![paddles?.left?.y, paddles?.right?.y, ball?.x, ball?.y, score?.left, score?.right,
            rally, games?.player, games?.opponent].every(Number.isFinite)) return;
        const state = engineStateRef.current;
        if (state.score.left !== score.left || state.score.right !== score.right) {
          setScores({ player: score.left, opponent: score.right });
        }
        if (games.player !== rounds.player || games.opponent !== rounds.opponent) {
          rounds = games;
          setMatch(rounds);
        }
        if (state.rally !== rally) setRally(rally);
        setMatchWinner(['Player', 'Opponent'].includes(msg.winner) ? msg.winner : null);
        Object.assign(state, { ball, paddles, score, rally });
        draw();
      }
    };

    saveState();
    draw();
    const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver(draw);
    observer?.observe(canvas, { attributeFilter: ['width', 'height'] });
    return () => {
      observer?.disconnect();
      stepRef.current = null;
      if (channel) channel.onmessage = null;
      rewindRef.current = null;
      if (motionQuery.removeEventListener) {
        motionQuery.removeEventListener('change', handleMotionChange);
      } else if (motionQuery.removeListener) {
        motionQuery.removeListener(handleMotionChange);
      }
    };
  }, [
    difficulty,
    mode,
    connected,
    guest,
    controls,
    canvasRef,
    playSound,
    pongSpin,
    speedMultiplier,
  ]);

  useEffect(() => {
    if (!matchHistory.length) return;
    try { localStorage.setItem('pongHistory', JSON.stringify(matchHistory)); } catch {}
  }, [matchHistory]);

  useEffect(() => {
    if (mode !== 'practice') return undefined;
    const handleRewind = (e) => {
      if (!shouldHandleGameKey(e, { isFocused: windowMeta?.isFocused ?? true })) return;
      if (e.repeat) return;
      if (e.key.toLowerCase() !== 'r') return;
      consumeGameKey(e);
      rewindRef.current?.(2);
    };
    window.addEventListener('keydown', handleRewind);
    return () => {
      window.removeEventListener('keydown', handleRewind);
    };
  }, [mode, windowMeta?.isFocused]);

  const reset = useCallback(() => {
    if (resetRef.current) resetRef.current();
  }, []);

  // --- WebRTC helpers ---
  const disconnect = useCallback(() => {
    const channel = channelRef.current;
    const peer = peerRef.current;
    channelRef.current = null;
    peerRef.current = null;
    if (channel) {
      channel.onmessage = channel.onopen = channel.onclose = null;
      channel.close();
    }
    peer?.close();
  }, []);

  useEffect(() => {
    setConnected(false);
    setLocalSDP('');
    setRemoteSDP('');
    setHosting(false);
    setNetworkNotice('');
    return disconnect;
  }, [mode, disconnect]);

  const connect = async (host) => {
    if (typeof RTCPeerConnection === 'undefined') {
      setNetworkNotice('WebRTC is unavailable. Use 2 Players to play locally.');
      return;
    }
    let offer;
    if (!host) {
      try { offer = JSON.parse(remoteSDP); } catch {}
      if (offer?.type !== 'offer' || typeof offer.sdp !== 'string') {
        setNetworkNotice('Paste a valid offer from the host.');
        return;
      }
    }
    disconnect();
    setHosting(host);
    setLocalSDP('');
    setNetworkNotice('Preparing a local connection…');
    let peer;
    try {
      peer = new RTCPeerConnection();
      peerRef.current = peer;
      const attach = (channel) => {
        channelRef.current = channel;
        channel.onopen = () => {
          if (peerRef.current !== peer) return;
          setNetworkNotice('');
          setConnected(true);
        };
        channel.onclose = () => {
          if (peerRef.current !== peer) return;
          disconnect();
          setConnected(false);
          setHosting(false);
          setLocalSDP('');
          setRemoteSDP('');
          setNetworkNotice('Connection closed. Create or join a new match.');
        };
      };
      peer.onicecandidate = (event) => {
        if (event.candidate || peerRef.current !== peer) return;
        setLocalSDP(JSON.stringify(peer.localDescription));
        setNetworkNotice(host ? 'Share the offer and paste the answer here.' : 'Send the generated answer to the host.');
      };
      if (host) {
        attach(peer.createDataChannel('pong'));
        await peer.setLocalDescription(await peer.createOffer());
      } else {
        peer.ondatachannel = (event) => attach(event.channel);
        await peer.setRemoteDescription(offer);
        await peer.setLocalDescription(await peer.createAnswer());
      }
    } catch {
      if (peer && peerRef.current !== peer) return;
      disconnect();
      setHosting(false);
      setNetworkNotice('Connection failed. Check the offer and try again.');
    }
  };

  const acceptAnswer = async () => {
    const peer = peerRef.current;
    try {
      const answer = JSON.parse(remoteSDP);
      if (!peer || answer?.type !== 'answer' || typeof answer.sdp !== 'string') throw new Error();
      await peer.setRemoteDescription(answer);
      setNetworkNotice('Waiting for the other player…');
    } catch {
      setNetworkNotice('Paste a valid answer from the joining player.');
    }
  };

  return (
    <div className={`${arcadeCss.surface} relative flex h-full w-full min-w-0 flex-col items-center gap-1 overflow-auto bg-slate-950 p-2 text-sm text-white`}>
      <div className={`${arcadeCss.pongField} flex min-h-40 w-full flex-1 items-center justify-center overflow-hidden rounded-lg bg-slate-900/60`}>
        <canvas
          ref={canvasRef}
          className="touch-none rounded-lg ring-1 ring-inset ring-slate-600"
          style={{ background: 'linear-gradient(90deg,#0b3348,#111b36 38%,#131932 62%,#3c1b33)' }}
          aria-label="Pong game board"
        />
      </div>
      <div className={arcadeCss.pongOptions}>
        <div className="text-center text-xs text-slate-300">
          {mode === 'local' ? 'P1 ↑ ↓ · P2 W/S · Touch each half to play' :
            guest ? 'Right paddle · ↑ ↓ or pointer · Host controls pause and reset' :
            'Left paddle · ↑ ↓, mouse, stick or touch'}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-slate-300">
          {mode === 'practice' ? (
            <div className="font-mono text-center text-cyan-200" aria-live="polite" role="status">
              Player: {scores.player} | Opponent: {scores.opponent} · Rally: {rally} (Best: {highScore})
            </div>
          ) : (
            <>
              <div className="font-mono text-center text-cyan-200" aria-live="polite" role="status">
                {mode === 'local' || mode === 'online'
                  ? `P1: ${scores.player} | P2: ${scores.opponent}`
                  : `Player: ${scores.player} | Opponent: ${scores.opponent}`}
              </div>
              <div>Games: {match.player} | {match.opponent}</div>
              <div>Rally: {rally}</div>
              {matchWinner && (
                <div className="mt-1 text-lg">Winner: {matchWinner}</div>
              )}
            </>
          )}

          {mode === 'practice' ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <label>Speed: {speedMultiplier.toFixed(1)}x</label>
              <input
                type="range"
                min="0.8"
                max="1.5"
                step="0.1"
                value={speedMultiplier}
                onChange={(e) => setSpeedMultiplier(parseFloat(e.target.value))}
                aria-label="Speed multiplier"
              />
            </div>
          ) : mode === 'cpu' ? (
            <div className="flex items-center gap-2">
              <span>AI difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                aria-label="AI difficulty"
                className="rounded border border-slate-600 bg-slate-800 p-1 text-white"
              >
                <option value="easy">Easy</option>
                <option value="normal">Normal</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <div className="flex flex-wrap justify-center gap-1">
            <button
              className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
              aria-pressed={mode === 'cpu'}
              onClick={() => { setMode('cpu'); setPaused(false); }}
            >
              vs CPU
            </button>
            <button
              className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
              aria-pressed={mode === 'local'}
              onClick={() => { setMode('local'); setPaused(false); }}
            >
              2 Players
            </button>
            <button
              className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
              aria-pressed={mode === 'online'}
              onClick={() => { setMode('online'); setPaused(false); }}
            >
              Online
            </button>
            <button
              className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
              aria-pressed={mode === 'practice'}
              onClick={() => { setMode('practice'); setPaused(false); }}
            >
              Practice
            </button>
          </div>

          {mode === 'online' && !connected && (
            <div className="mt-2 flex flex-col items-center space-y-2 w-full px-4">
              <button
                className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
                onClick={() => connect(true)}
              >
                Create
              </button>
              {networkNotice && <p role="alert" className="text-xs text-amber-200">{networkNotice}</p>}
              {localSDP && (
                <textarea
                  className="w-full text-black"
                  value={localSDP}
                  readOnly
                  aria-label={hosting ? 'Generated offer SDP' : 'Generated answer SDP'}
                />
              )}
              <textarea
                className="w-full text-black"
                placeholder={hosting ? 'Paste answer' : 'Paste offer'}
                value={remoteSDP}
                onChange={(e) => setRemoteSDP(e.target.value)}
                aria-label="Remote SDP"
              />
              <button
                className="px-2 py-1 bg-slate-800 rounded hover:bg-slate-700 aria-pressed:bg-cyan-300 aria-pressed:text-slate-950"
                onClick={hosting ? acceptAnswer : () => connect(false)}
              >
                {hosting ? 'Set Answer' : 'Join'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-1">
            <button
              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded"
              disabled={guest || !!matchWinner}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded"
              onClick={() => setSound((s) => !s)}
            >
              Sound: {sound ? 'On' : 'Off'}
            </button>
            <button
              className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded"
              disabled={guest}
              onClick={reset}
            >
              Reset
            </button>
            {mode === 'practice' && (
              <button
                className="px-3 py-1 bg-slate-700 hover:bg-slate-600 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => rewindRef.current?.(2)}
                disabled={!canRewind}
                aria-label="Rewind 2 seconds"
              >
                Rewind 2s
              </button>
            )}
          </div>

        </div>
        {matchHistory.length > 0 && (
          <div className="mt-2 max-h-24 overflow-y-auto text-sm">
            {matchHistory.map((h, i) => (
              <div key={i}>
                {h.player} - {h.opponent} ({h.winner})
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const Pong = ({ windowMeta }) => (
  <SettingsProvider>
    <PongInner windowMeta={windowMeta} />
  </SettingsProvider>
);

export default Pong;
