"use client";

import arcadeCss from '../../components/apps/compactArcade.module.css';
import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { GameState } from './gameLogic';
import level from '../../public/apps/phaser_matter/level1.json';
import usePersistedState from '../../hooks/usePersistedState';
import usePrefersReducedMotion from '../../hooks/usePrefersReducedMotion';

type Action = 'left' | 'right' | 'jump';

interface PhaserMatterProps {
  windowMeta?: { isFocused?: boolean };
  getDailySeed?: () => Promise<string>;
}

const PhaserMatter: React.FC<PhaserMatterProps> = ({ getDailySeed, windowMeta }) => {
  void getDailySeed;
  const containerRef = useRef<HTMLDivElement>(null);
  const isFocused = windowMeta?.isFocused ?? true;
  const prefersReducedMotion = usePrefersReducedMotion();
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [completed, setCompleted] = useState(false);
  const [round, setRound] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [coins, setCoins] = useState(0);
  const pausedRef = useRef(false);
  const controls = useRef({
    left: false,
    right: false,
    jumpHeld: false,
    jumpPressed: false,
  });

  const [keyMap, setKeyMap] = usePersistedState<Record<Action, string>>('phaser-keys', {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    jump: 'Space',
  });
  const [padMap, setPadMap] = usePersistedState<Record<Action, number>>('phaser-pad', {
    left: 14,
    right: 15,
    jump: 0,
  });
  const [bufferWindow, setBufferWindow] = usePersistedState<number>('phaser-buffer', 100);
  const bufferRef = useRef(bufferWindow);
  useEffect(() => {
    bufferRef.current = bufferWindow;
  }, [bufferWindow]);
  const keyMapRef = useRef(keyMap);
  useEffect(() => {
    keyMapRef.current = keyMap;
  }, [keyMap]);
  const padMapRef = useRef(padMap);
  useEffect(() => {
    padMapRef.current = padMap;
  }, [padMap]);
  const [waiting, setWaiting] = useState<
    null | { device: 'key' | 'pad'; action: Action }
  >(null);

  pausedRef.current = !isFocused || paused || completed || !!waiting;
  useEffect(() => {
    if (prefersReducedMotion) setPaused(true);
  }, [prefersReducedMotion]);
  useEffect(() => {
    if (paused || !isFocused || waiting) {
      controls.current = { left: false, right: false, jumpHeld: false, jumpPressed: false };
    }
    if (waiting && isFocused) containerRef.current?.focus();
  }, [paused, isFocused, waiting]);

  const actions: { action: Action; label: string }[] = [
    { action: 'left', label: 'Left' },
    { action: 'right', label: 'Right' },
    { action: 'jump', label: 'Jump' },
  ];

  useEffect(() => {
    // ensure container receives keyboard focus
    containerRef.current?.focus();
  }, []);

  // Keyboard input and remapping
  useEffect(() => {
    if (!containerRef.current) return;
    // scope listener to the game container to avoid global key events
    const target = containerRef.current;
    const handle = (e: KeyboardEvent) => {
      if (!isFocused || e.ctrlKey || e.metaKey || e.altKey) return;
      if (waiting && e.key === 'Escape') {
        e.preventDefault();
        setWaiting(null);
        return;
      }
      if (waiting?.device === 'key' && e.type === 'keydown') {
        if (e.code === 'Tab') return;
        e.preventDefault();
        setKeyMap((prev) => {
          const duplicate = (Object.keys(prev) as Action[]).find((a) => prev[a] === e.code);
          return { ...prev, ...(duplicate ? { [duplicate]: prev[waiting.action] } : {}), [waiting.action]: e.code };
        });
        setWaiting(null);
        return;
      }
      if (pausedRef.current || e.target instanceof HTMLButtonElement) return;
      const pressed = e.type === 'keydown';
      const action = (Object.keys(keyMapRef.current) as Action[]).find(
        (a) => keyMapRef.current[a] === e.code,
      );
      if (action) {
        e.preventDefault();
        if (action === 'jump') {
          if (pressed && !controls.current.jumpHeld) controls.current.jumpPressed = true;
          controls.current.jumpHeld = pressed;
        } else {
          controls.current[action] = pressed;
        }
      }
    };
    const release = () => {
      controls.current = { left: false, right: false, jumpHeld: false, jumpPressed: false };
    };
    target.addEventListener('focusout', release);
    target.addEventListener('keydown', handle);
    target.addEventListener('keyup', handle);
    return () => {
      target.removeEventListener('focusout', release);
      target.removeEventListener('keydown', handle);
      target.removeEventListener('keyup', handle);
    };
  }, [waiting, setKeyMap, isFocused]);

  // Gamepad remapping polling when waiting
  useEffect(() => {
    if (!isFocused || !waiting || waiting.device !== 'pad') return;
    // poll at 100ms intervals instead of every frame to reduce CPU
    const interval = setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const gp of pads) {
        if (!gp) continue;
        for (let i = 0; i < gp.buttons.length; i++) {
          if (gp.buttons[i].pressed) {
            setPadMap((prev) => ({ ...prev, [waiting.action]: i }));
            setWaiting(null);
            return;
          }
        }
      }
    }, 100);
    return () => clearInterval(interval);
  }, [waiting, setPadMap, isFocused]);

  useEffect(() => {
    if (!containerRef.current || loadError) return;
    let disposed = false;

    class LevelScene extends Phaser.Scene {
      player!: Phaser.Physics.Matter.Image;
      declare gameState: GameState;
      lastGrounded = -Infinity;
      accumulator = 0;
      simulationTime = 0;
      coyoteTime = 100; // ms
      jumpBufferTimer = 0;
      padJumpWasPressed = false;
      checkpointFlags: { body: MatterJS.BodyType; flag: Phaser.GameObjects.Rectangle }[] = [];
      coins: { body: MatterJS.BodyType; sprite: Phaser.GameObjects.Container }[] = [];
      coinText!: Phaser.GameObjects.Text;

      constructor() {
        super('level');
      }

      preload() {
        this.load.svg('player', '/apps/phaser_matter/player.svg', { width: 32, height: 32 });
      }

      create() {
        // The level is bundled. Only its player sprite needs a runtime load.
        if (!this.textures.exists('player')) {
          if (!disposed) setLoadError(true);
          return;
        }
        const data = level;
        this.gameState = new GameState(data.spawn);

        // collision categories for broad-phase filtering
        // player interacts with scenery + interactive objects only
        const CAT_PLAYER = 0x0001;
        const CAT_SCENERY = 0x0002;
        const CAT_INTERACTIVE = 0x0004;

        // Render a dusk landscape once per round. Each ridge uses a different
        // scroll factor while the sky stays anchored to the camera.
        const sky = this.add.graphics().setScrollFactor(0).setDepth(-100);
        const colors = [0x182650, 0x273770, 0x414784, 0x65558f, 0x905f92, 0xc77691, 0xf59b83, 0xffce92];
        colors.forEach((color, index) => {
          sky.fillStyle(color).fillRect(0, index * 60, 800, index === 7 ? 180 : 60);
        });
        for (let i = 1; i < 80; i += 1) {
          sky.fillStyle(0xffffff, 0.25 + (i % 6) / 10).fillCircle((i * 109) % 800, (i * i + 31) % 230, 1 + i % 2);
        }
        sky.fillStyle(0xffdda5, 0.14).fillCircle(606, 209, 98);
        sky.fillStyle(0xffdfa7, 0.24).fillCircle(606, 209, 80);
        sky.fillStyle(0xffecbd).fillCircle(606, 209, 64);
        for (let i = 0; i < 12; i += 1) {
          const x = (i * 223) % 800;
          const y = 182 + (i * 81) % 128;
          sky.fillStyle(0xffe8d9, 0.34).fillRoundedRect(x, y, 38 + (i % 3) * 35, 6, 3);
        }
        data.parallaxLayers.forEach((layer, index) => {
          const color = Phaser.Display.Color.HexStringToColor(layer.color).color;
          const peaks = this.add.graphics().setScrollFactor(layer.scrollFactor).setDepth(-80 + index);
          for (let i = 0; i < 10; i += 1) {
            const x = i * 190 - 40 + index * 90;
            const y = 237 + index * 88 + (i * 73) % 101;
            peaks.fillStyle(color).fillTriangle(x - 254, 600, x, y, x + 254, 600);
            peaks.fillStyle(0x273152, 0.34).fillTriangle(x, y, x + 254, 600, x - 35, 600);
            if (!index) peaks.fillStyle(0xffdfce, 0.76).fillTriangle(x - 26, y + 37, x, y, x + 23, y + 33);
          }
        });
        const woods = this.add.graphics().setScrollFactor(0.76).setDepth(-45);
        woods.fillStyle(0x1a3752).fillRect(0, 516, data.bounds.width, 84);
        for (let i = 0; i < 65; i += 1) {
          const x = i * 26;
          const y = 400 + ((i * 37) % 90);
          woods.fillStyle(i % 3 ? 0x1a3752 : 0x224165);
          woods.fillTriangle(x - 34, 532, x, y, x + 34, 532);
          woods.fillTriangle(x - 21, y + 48, x, y - 14, x + 21, y + 48);
        }

        const terrain = this.add.graphics();
        data.platforms.forEach((p) => {
          const x = p.x - p.width / 2;
          const y = p.y - p.height / 2;
          terrain.fillStyle(0x0c1c31).fillRect(x, y, p.width, p.height);
          terrain.fillStyle(0x278a8a).fillRect(x, y, p.width, 9);
          terrain.fillStyle(0x68f2ca).fillRect(x, y, p.width, 4);
          for (let i = 0; i < p.width - 15; i += 27) {
            terrain.fillStyle(0x205168).fillRect(x + i + 5, y + 11, 13, 5);
          }
          this.matter.add.rectangle(p.x, p.y, p.width, p.height, {
            isStatic: true,
            collisionFilter: { category: CAT_SCENERY, mask: CAT_PLAYER },
          });
        });

        // Hazards and other interactive bodies collide only with player
        data.hazards.forEach((h) => {
          const top = h.y - h.height / 2;
          const left = h.x - h.width / 2;
          terrain.fillStyle(0xd8274f).fillRect(left, top, h.width, h.height);
          terrain.fillStyle(0xff8992).fillRect(left, top, h.width, 4);
          terrain.fillStyle(0xffcbd6);
          for (let i = 0; i < 3; i += 1) {
            const x = left + i * 12 + 2;
            terrain.fillTriangle(x, top + 21, x + 6, top + 10, x + 12, top + 21);
          }
          this.matter.add.rectangle(h.x, h.y, h.width, h.height, {
            isStatic: true,
            label: 'hazard',
            collisionFilter: { category: CAT_INTERACTIVE, mask: CAT_PLAYER },
          });
        });

        // Coins
        data.coins?.forEach((c: any) => {
          const body = this.matter.add.rectangle(c.x, c.y, c.width, c.height, {
            isStatic: true,
            isSensor: true,
            label: 'coin',
            collisionFilter: { category: CAT_INTERACTIVE, mask: CAT_PLAYER },
          });
          const sprite = this.add.container(c.x, c.y, [
            this.add.circle(0, 0, 16, 0xffc84e, 0.2),
            this.add.circle(0, 0, 11, 0xf59e0b).setStrokeStyle(2, 0xfff1a6),
            this.add.rectangle(0, 0, 5, 13, 0xfff3ae),
            this.add.rectangle(-5, -5, 3, 3, 0xffffff),
          ]);
          this.coins.push({ body, sprite });
        });

        // Checkpoints with flags
        data.checkpoints.forEach((c: any) => {
          const body = this.matter.add.rectangle(c.x, c.y, c.width, c.height, {
            isStatic: true,
            isSensor: true,
            label: 'checkpoint',
            collisionFilter: { category: CAT_INTERACTIVE, mask: CAT_PLAYER },
          });
          terrain.fillStyle(0xcbd5e1).fillRect(c.x - 2, c.y - c.height, 4, c.height + 20);
          const flag = this.add.rectangle(c.x, c.y - c.height, 28, 18, 0x60a5fa).setOrigin(0);
          terrain.fillStyle(0xf8fafc).fillCircle(c.x, c.y - c.height - 4, 4);
          this.checkpointFlags.push({ body, flag });
        });


        this.player = this.matter.add.image(data.spawn.x, data.spawn.y, 'player', undefined, {
          shape: { type: 'rectangle', width: 32, height: 32 },
          collisionFilter: { category: CAT_PLAYER, mask: CAT_SCENERY | CAT_INTERACTIVE },
        });

        this.player.setFixedRotation();
        this.coinText = this.add
          .text(16, 16, 'Coins  0 / ' + level.coins.length, { fontSize: '24px', color: '#ffedaa', backgroundColor: '#112340', padding: { x: 12, y: 8 } })
          .setScrollFactor(0);

        // Camera dead-zone
        this.cameras.main.setBounds(0, 0, data.bounds.width, data.bounds.height);
        this.cameras.main.setDeadzone(data.bounds.deadZoneWidth, data.bounds.deadZoneHeight);
        this.cameras.main.startFollow(this.player);

        // Multiple contacts (e.g. ground and a coin) can start in the same tick.
        this.matter.world.on('collisionstart', (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
          for (const { bodyA, bodyB } of event.pairs) {
            const body = bodyA === this.player.body ? bodyB : bodyA;
            if (body.label === 'checkpoint') {
              const cp = this.checkpointFlags.find((c) => c.body === body);
              cp?.flag.setFillStyle(0x34d399);
              this.gameState.setCheckpoint(body.position);
            } else if (body.label === 'hazard') {
              this.respawn();
            } else if (body.label === 'coin') {
              const idx = this.coins.findIndex((c) => c.body === body);
              if (idx < 0) continue;
              const [coin] = this.coins.splice(idx, 1);
              coin.sprite.destroy();
              this.matter.world.remove(coin.body);
              const count = this.gameState.addCoin();
              this.coinText.setText('Coins  ' + count + ' / ' + level.coins.length);
              setCoins(count);
              if (!this.coins.length) setCompleted(true);
            }
          }
        });
      }

      respawn() {
        const spawn = this.gameState.getRespawnPoint();
        this.player.setPosition(spawn.x, spawn.y);
        this.player.setVelocity(0, 0);
        this.lastGrounded = -Infinity;
        this.jumpBufferTimer = 0;
      }

      update(_time: number, delta: number) {
        if (!this.player) return;
        if (pausedRef.current || document.hidden) return;
        const stepMs = 1000 / 60;
        this.accumulator += Math.min(100, delta);
        while (this.accumulator + 1e-8 >= stepMs) {
          this.simulationTime += stepMs;
          this.stepControls(this.simulationTime, stepMs);
          this.matter.world.step(stepMs);
          if (this.player.y > level.bounds.fallY) this.respawn();
          this.accumulator -= stepMs;
        }
      }

      stepControls(time: number, delta: number) {
        const ctrl = controls.current;
        const pad = this.input.gamepad?.getPad(0);
        const mapping = padMapRef.current;
        const left = ctrl.left || pad?.buttons[mapping.left]?.pressed;
        const right = ctrl.right || pad?.buttons[mapping.right]?.pressed;
        const jump = pad?.buttons[mapping.jump]?.pressed ?? false;
        if (jump && !this.padJumpWasPressed) ctrl.jumpPressed = true;
        this.padJumpWasPressed = jump;
        this.player.setVelocityX(left ? -5 : right ? 5 : 0);
        if (left || right) this.player.setFlipX(!!left);

        // A stationary vertical velocity also occurs at the apex of a jump.
        // Test contact with platform tops before granting another jump.
        const body = this.player.body as MatterJS.BodyType;
        const grounded = Math.abs(body.velocity.y) < 0.1 && level.platforms.some((p) =>
          Math.abs(this.player.x - p.x) < p.width / 2 + 16 &&
          Math.abs(this.player.y + 16 - (p.y - p.height / 2)) <= 1);
        if (grounded) this.lastGrounded = time;

        if (ctrl.jumpPressed) this.jumpBufferTimer = bufferRef.current;
        if ((ctrl.jumpPressed || this.jumpBufferTimer > 0) && time - this.lastGrounded < this.coyoteTime) {
          this.player.setVelocityY(-10);
          this.lastGrounded = -Infinity;
          this.jumpBufferTimer = 0;
          if (!ctrl.jumpPressed) {
            this.player.setTintFill(0xffff00);
            this.time.delayedCall(100, () => this.player.clearTint());
          }
        }
        ctrl.jumpPressed = false;
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - delta);
      }
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      width: 800,
      height: 600,
      parent: containerRef.current,
      input: { gamepad: true, keyboard: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      physics: {
        default: 'matter',
        matter: {
          autoUpdate: false,
          gravity: { y: 1 },
          positionIterations: 4,
          velocityIterations: 3,
          constraintIterations: 2,
        },
      },
      scene: LevelScene,
    });
    const pause = () => setPaused(true);
    const handleVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', pause);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(([entry]) => {
      // Desktop windows resize independently of the browser. A plain refresh
      // reuses Phaser's last parent size while the sidebar is changing width.
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) game.scale?.setParentSize(width, height);
    });
    resize?.observe(containerRef.current);
    return () => {
      disposed = true;
      resize?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', pause);
      game.destroy(true);
    };
  }, [round, loadError]);

  const bind = (key: Action) => {
    const release = () => {
      if (key === 'jump') controls.current.jumpHeld = false;
      else controls.current[key] = false;
    };
    return {
      onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
        if (pausedRef.current) return;
        event.preventDefault();
        containerRef.current?.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        if (key === 'jump') {
          controls.current.jumpPressed = true;
          controls.current.jumpHeld = true;
        } else controls.current[key] = true;
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
    };
  };

  return (
    <div className={`${arcadeCss.surface} relative flex h-full flex-wrap content-start gap-3 overflow-auto bg-slate-950 p-2 text-white`}>
      <div className={`${arcadeCss.labStage} min-w-0 grow basis-[360px] self-start`}>
        <div
          ref={containerRef}
          className={`${arcadeCss.labBoard} relative aspect-[4/3] overflow-hidden rounded-xl bg-[#182650] focus-visible:ring-2 focus-visible:ring-cyan-300`}
          tabIndex={0}
          role="group"
          aria-label="Physics Lab playfield"
        >
          {loadError && (
            <div role="alert" className="absolute inset-0 z-10 grid place-content-center gap-3 bg-slate-950/75 p-4 text-center">
              <p>The player could not load. Retry to restart this level.</p>
              <button type="button" className="rounded bg-cyan-300 px-3 py-2 font-bold text-slate-950"
                onClick={() => { setLoadError(false); containerRef.current?.focus(); }}>Retry</button>
            </div>
          )}
          {!loadError && (paused || completed) && (
            <div className="absolute inset-0 z-10 grid place-content-center bg-slate-950/60 text-center">
              <strong className="text-lg text-cyan-100">{completed ? 'Both coins collected!' : 'Paused'}</strong>
            </div>
          )}
        </div>
        <div className={`${arcadeCss.labActions} mt-2 flex touch-none items-center gap-2`}>
          {actions.map(({ action, label }) => (
            <button
              key={action}
              type="button"
              aria-label={action === 'jump' ? label : 'Move ' + action}
              disabled={loadError || paused || completed || !!waiting}
              className={action === 'jump'
                ? 'ml-auto h-12 rounded-lg bg-cyan-300 px-6 font-bold text-slate-950 active:bg-cyan-100 disabled:opacity-50'
                : 'h-12 w-16 rounded-lg border border-slate-600 bg-slate-800 text-xl active:bg-slate-600 disabled:opacity-50'}
              {...bind(action)}
            >
              {action === 'left' ? '◀' : action === 'right' ? '▶' : 'Jump ↑'}
            </button>
          ))}
        </div>
      </div>
      <aside className={`${arcadeCss.labSettings} w-full grow basis-60 space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-white`}>
        <p role="status">{completed ? 'Level complete!' : 'Collect both coins. Jump over the red barrier.'} {coins}/{level.coins.length}</p>
        <div className="flex gap-3">
          <button className="rounded bg-slate-700 px-3 py-2" disabled={loadError || completed} onClick={() => { setPaused(!paused); containerRef.current?.focus(); }}>{paused ? 'Resume' : 'Pause'}</button>
          <button className="rounded bg-slate-700 px-3 py-2" onClick={() => { setLoadError(false); setCompleted(false); setCoins(0); setPaused(false); setRound((n) => n + 1); containerRef.current?.focus(); }}>Restart</button>
          {waiting && <button onClick={() => setWaiting(null)}>Cancel</button>}
        </div>
        {waiting && (
          <div className="rounded-lg border border-kali-control/50 bg-kali-control/10 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-kali-control">
            Press a {waiting.device === 'key' ? 'key' : 'button'}...
          </div>
        )}
        <section className="space-y-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Keyboard</h2>
          <div className="space-y-1">
            {actions.map((entry) => (
              <div key={`key-${entry.action}`} className="flex items-center justify-between gap-2">
                <span>{entry.label}</span>
                <button
                  type="button"
                  onClick={() => setWaiting({ device: 'key', action: entry.action })}
                  className="rounded-md border border-kali-border/70 bg-kali-background/40 px-2 py-1 text-xs font-medium text-white transition hover:border-kali-control hover:text-kali-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                >
                  {keyMap[entry.action]}
                </button>
              </div>
            ))}
          </div>
        </section>
        <section className="space-y-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Gamepad</h2>
          <div className="space-y-1">
            {actions.map((entry) => (
              <div key={`pad-${entry.action}`} className="flex items-center justify-between gap-2">
                <span>{entry.label}</span>
                <button
                  type="button"
                  onClick={() => setWaiting({ device: 'pad', action: entry.action })}
                  className="rounded-md border border-kali-border/70 bg-kali-background/40 px-2 py-1 text-xs font-medium text-white transition hover:border-kali-control hover:text-kali-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
                >
                  {padMap[entry.action]}
                </button>
              </div>
            ))}
          </div>
        </section>
        <section className="space-y-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Jump Buffer</h2>
          <label htmlFor="jump-buffer" className="block space-y-2 text-xs text-white/70">
            <span>Control how long a jump input remains buffered after pressing the button.</span>
            <input
              id="jump-buffer"
              type="range"
              min={0}
              max={300}
              value={bufferWindow}
              onChange={(e) => setBufferWindow(Number(e.target.value))}
              aria-label="Jump buffer window"
              className="w-full accent-kali-control"
            />
          </label>
          <div className="text-right text-xs font-semibold text-kali-control">{bufferWindow}ms</div>
        </section>
      </aside>
    </div>
  );
};

export default PhaserMatter;
