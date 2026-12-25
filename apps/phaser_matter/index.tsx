"use client";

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
    if (!containerRef.current) return;

    class LevelScene extends Phaser.Scene {
      player!: Phaser.Physics.Matter.Image;
      declare gameState: GameState;
      lastGrounded = -Infinity;
      accumulator = 0;
      simulationTime = 0;
      coyoteTime = 100; // ms
      jumpBufferTimer = 0;
      padJumpWasPressed = false;
      parallax: Phaser.GameObjects.Rectangle[] = [];
      checkpointFlags: { body: MatterJS.BodyType; flag: Phaser.GameObjects.Rectangle }[] = [];
      coins: { body: MatterJS.BodyType; sprite: Phaser.GameObjects.Rectangle }[] = [];
      coinText!: Phaser.GameObjects.Text;

      constructor() {
        super('level');
      }

      preload() {
        this.load.svg('player', '/apps/phaser_matter/player.svg', { width: 32, height: 32 });
      }

      create() {
        const data = level;
        this.gameState = new GameState(data.spawn);

        // collision categories for broad-phase filtering
        // player interacts with scenery + interactive objects only
        const CAT_PLAYER = 0x0001;
        const CAT_SCENERY = 0x0002;
        const CAT_INTERACTIVE = 0x0004;

        // Parallax background layers
        data.parallaxLayers?.forEach((l: any) => {
          const color = Phaser.Display.Color.HexStringToColor(l.color).color;
          const rect = this.add
            .rectangle(
              data.bounds.width / 2,
              data.bounds.height / 2,
              data.bounds.width,
              data.bounds.height,
              color,
            )
            .setScrollFactor(l.scrollFactor)
            .setDepth(-100);
          this.parallax.push(rect);
        });

        // Platforms (collide only with player)
        data.platforms.forEach((p) => {
          this.add.rectangle(p.x, p.y, p.width, p.height, 0x1e293b);
          this.matter.add.rectangle(p.x, p.y, p.width, p.height, {
            isStatic: true,
            collisionFilter: { category: CAT_SCENERY, mask: CAT_PLAYER },
          });
        });

        // Hazards and other interactive bodies collide only with player
        data.hazards.forEach((h) => {
          this.add.rectangle(h.x, h.y, h.width, h.height, 0xe11d48);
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
          const sprite = this.add
            .rectangle(c.x, c.y, c.width, c.height, 0xffd700)
            .setOrigin(0.5);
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
          const flag = this.add
            .rectangle(c.x, c.y - c.height / 2, 10, 30, 0xff0000)
            .setOrigin(0.5, 1);
          this.checkpointFlags.push({ body, flag });
        });


        this.player = this.matter.add.image(data.spawn.x, data.spawn.y, 'player', undefined, {
          shape: { type: 'rectangle', width: 32, height: 32 },
          collisionFilter: { category: CAT_PLAYER, mask: CAT_SCENERY | CAT_INTERACTIVE },
        });

        this.player.setFixedRotation();
        this.coinText = this.add
          .text(16, 16, 'Coins: 0', { color: '#ffffff' })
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
              cp?.flag.setFillStyle(0x00ff00);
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
              this.coinText.setText('Coins: ' + count);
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
    const resize = new ResizeObserver(() => game.scale?.refresh());
    resize.observe(containerRef.current);
    return () => {
      resize.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', pause);
      game.destroy(true);
    };
  }, [round]);

  const bind = (key: Action) => {
    const release = () => {
      if (key === 'jump') controls.current.jumpHeld = false;
      else controls.current[key] = false;
    };
    return {
      onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
        if (pausedRef.current) return;
        event.preventDefault();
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
    <div className="flex h-full flex-wrap content-start gap-4 overflow-auto text-white">
      <div
        ref={containerRef}
        className="relative min-w-0 grow basis-96 aspect-[4/3] self-start overflow-hidden rounded-2xl border border-kali-border/80 bg-kali-surface/95 shadow-lg backdrop-blur focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
        tabIndex={0}
      >
        <div className="pointer-events-none absolute inset-0 rounded-2xl border border-kali-border/60" aria-hidden="true" />
        <div className="absolute inset-x-3 bottom-2 z-10 touch-none flex items-center justify-between gap-4 pointer-events-none">
          <button
            type="button"
            aria-label="Move left"
            className="pointer-events-auto rounded-full border border-[color:var(--kali-border)] bg-kali-surface/85 px-4 py-3 text-xl font-semibold text-[color:var(--kali-text)] shadow transition-colors hover:border-[color:var(--color-control-accent)] hover:bg-[color:color-mix(in_srgb,var(--color-control-accent)_22%,var(--kali-surface))] hover:text-[color:var(--color-inverse)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
            {...bind('left')}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Move right"
            className="pointer-events-auto rounded-full border border-[color:var(--kali-border)] bg-kali-surface/85 px-4 py-3 text-xl font-semibold text-[color:var(--kali-text)] shadow transition-colors hover:border-[color:var(--color-control-accent)] hover:bg-[color:color-mix(in_srgb,var(--color-control-accent)_22%,var(--kali-surface))] hover:text-[color:var(--color-inverse)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
            {...bind('right')}
          >
            ▶
          </button>
          <button
            type="button"
            aria-label="Jump"
            className="pointer-events-auto rounded-full border border-[color:var(--kali-border)] bg-kali-surface/85 px-4 py-3 text-xl font-semibold text-[color:var(--kali-text)] shadow transition-colors hover:border-[color:var(--color-control-accent)] hover:bg-[color:color-mix(in_srgb,var(--color-control-accent)_22%,var(--kali-surface))] hover:text-[color:var(--color-inverse)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-focus-ring)]"
            {...bind('jump')}
          >
            ⇧
          </button>
        </div>
      </div>
      <aside className="w-full space-y-4 rounded-2xl border border-kali-border/80 bg-kali-surface/95 p-4 text-sm leading-relaxed text-white shadow-lg backdrop-blur grow basis-64">
        <p role="status">{completed ? 'Level complete!' : 'Collect both coins. Jump over the red barrier.'} {coins}/{level.coins.length}</p>
        <div className="flex gap-3">
          <button className="rounded bg-slate-700 px-3 py-2" disabled={completed} onClick={() => { setPaused(!paused); containerRef.current?.focus(); }}>{paused ? 'Resume' : 'Pause'}</button>
          <button className="rounded bg-slate-700 px-3 py-2" onClick={() => { setCompleted(false); setCoins(0); setPaused(false); setRound((n) => n + 1); containerRef.current?.focus(); }}>Restart</button>
          {waiting && <button onClick={() => setWaiting(null)}>Cancel</button>}
        </div>
        {waiting && (
          <div className="rounded-lg border border-kali-control/50 bg-kali-control/10 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-kali-control">
            Press a {waiting.device === 'key' ? 'key' : 'button'}...
          </div>
        )}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-kali-control/80">Keyboard</h2>
          <div className="space-y-2">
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
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-kali-control/80">Gamepad</h2>
          <div className="space-y-2">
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
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-kali-control/80">Jump Buffer</h2>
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
