import { options } from '../config/tuning';
import { Controls, noControls } from '../engine/player';

export type FormFactor = 'inner' | 'cover' | 'desktop';

/** Which screen is this? The Fold's wide inner one, its narrow cover (or any phone), or a computer. */
export function formFactor(): FormFactor {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const touch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!touch && w >= 900) return 'desktop';
  return Math.min(w, h) < 520 ? 'cover' : 'inner';
}

/** Radius of the thumb stick in CSS pixels. */
export const STICK = 54;
/** Radians for one CSS pixel of thumb travel. */
const LOOK_X = 0.0066;
const LOOK_Y = 0.0052;

type Role = 'stick' | 'look' | 'fire' | 'aim' | 'tap';

interface Finger {
  role: Role;
  id: string;
  x: number;
  y: number;
  sx: number;
  sy: number;
  t: number;
  down: number;
  el: HTMLElement | null;
}

/** Thumbs, keyboard and mouse, gamepad and tilting, all turned into the same set of wishes. */
export class Input {
  public readonly controls: Controls = noControls();
  public readonly stick = { active: false, ox: 0, oy: 0, dx: 0, dy: 0 };
  /** AIM stays on after a tap, until the next tap. */
  public aimOn = false;
  public active = false;
  public usingTouch = false;
  /** Called for buttons that open something: 'bag', 'menu'. */
  public onButton: ((id: string) => void) | null = null;
  private fingers = new Map<number, Finger>();
  private keys = new Set<string>();
  private mouse = { fire: false, aim: false };
  private pad: boolean[] = [];
  private padUsed = false;
  private look = { x: 0, y: 0 };
  private tilt: { b: number; g: number } | null = null;
  private pushed = 0;

  constructor(private canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.release());
    window.addEventListener('mousemove', (e) => {
      if (!this.active || document.pointerLockElement !== this.canvas) return;
      this.look.x += e.movementX * 0.0022;
      this.look.y -= e.movementY * 0.0022;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.fire = false;
      if (e.button === 2) this.mouse.aim = false;
    });
    if (import.meta.env.MODE !== 'page') window.addEventListener('deviceorientation', (e) => this.tilted(e));
  }

  public setActive(on: boolean): void {
    this.active = on;
    this.aimOn = false;
    this.release();
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }

  /** Lets go of everything, as when the game loses the screen. */
  public release(): void {
    this.fingers.forEach((f) => f.el?.classList.remove('down'));
    this.fingers.clear();
    this.keys.clear();
    this.mouse.fire = this.mouse.aim = false;
    this.stick.active = false;
    this.pushed = 0;
    Object.assign(this.controls, noControls());
  }

  // ------------------------------------------------------------------ thumbs

  /** Listens to a layer that covers the screen. Buttons in it carry data-b="name". */
  public attach(layer: HTMLElement): void {
    layer.addEventListener('pointerdown', (e) => this.down(e, layer));
    layer.addEventListener('pointermove', (e) => this.move(e));
    const up = (e: PointerEvent) => this.up(e);
    layer.addEventListener('pointerup', up);
    layer.addEventListener('pointercancel', up);
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down(e: PointerEvent, layer: HTMLElement): void {
    if (!this.active) return;
    e.preventDefault();
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
    if (e.pointerType === 'mouse') {
      if (el) {
        this.press(el.dataset.b!);
        return;
      }
      if (document.pointerLockElement !== this.canvas) void this.canvas.requestPointerLock?.();
      if (e.button === 0) this.mouse.fire = true;
      if (e.button === 2) this.mouse.aim = true;
      return;
    }
    this.usingTouch = true;
    try {
      layer.setPointerCapture(e.pointerId);
    } catch {
      // The finger has already left.
    }
    const f: Finger = { role: 'look', id: '', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, down: e.timeStamp, el };
    if (el) {
      f.id = el.dataset.b!;
      f.role = f.id === 'fire' ? 'fire' : f.id === 'aim' ? 'aim' : 'tap';
      el.classList.add('down');
      this.press(f.id);
    } else {
      const side = options.leftHanded ? window.innerWidth - e.clientX : e.clientX;
      const taken = [...this.fingers.values()].some((o) => o.role === 'stick');
      if (side < window.innerWidth * 0.44 && !taken) {
        f.role = 'stick';
        Object.assign(this.stick, { active: true, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 });
      }
    }
    this.fingers.set(e.pointerId, f);
  }

  private move(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    e.preventDefault();
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    const dt = Math.max(1, e.timeStamp - f.t);
    f.x = e.clientX;
    f.y = e.clientY;
    f.t = e.timeStamp;
    if (f.role === 'stick') {
      let x = e.clientX - this.stick.ox;
      let y = e.clientY - this.stick.oy;
      const d = Math.hypot(x, y);
      // The base follows a thumb that wanders off.
      if (d > STICK * 1.55) {
        const over = d - STICK * 1.55;
        this.stick.ox += (x / d) * over;
        this.stick.oy += (y / d) * over;
      }
      if (d > STICK) {
        x *= STICK / d;
        y *= STICK / d;
      }
      this.stick.dx = x;
      this.stick.dy = y;
      return;
    }
    if (f.role === 'tap' && Math.hypot(f.x - f.sx, f.y - f.sy) < 14) return;
    // Slow thumbs aim finely, quick ones turn round.
    const speed = Math.hypot(dx, dy) / dt;
    const gain = 0.78 + Math.min(1.05, speed * 0.62);
    this.look.x += dx * LOOK_X * gain;
    this.look.y -= dy * LOOK_Y * gain;
  }

  private up(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    f.el?.classList.remove('down');
    if (f.role === 'stick') {
      this.stick.active = false;
      this.pushed = 0;
    }
    // Held AIM ends with the finger, a tapped one stays.
    if (f.role === 'aim' && e.timeStamp - f.down > 260) this.aimOn = false;
  }

  private press(id: string): void {
    const c = this.controls;
    if (id === 'aim') this.aimOn = !this.aimOn;
    else if (id === 'roll') c.roll = true;
    else if (id === 'crouch') c.crouch = true;
    else if (id === 'reload') c.reload = true;
    else if (id === 'heal') c.heal = true;
    else if (id === 'use') c.use = true;
    else if (id === 'talk') c.talk = true;
    else if (id !== 'fire') this.onButton?.(id);
  }

  // ------------------------------------------------------------------ keys, tilting, gamepad

  private key(e: KeyboardEvent, on: boolean): void {
    if (!on) {
      this.keys.delete(e.code);
      return;
    }
    if (!this.active || e.repeat) return;
    this.keys.add(e.code);
    const c = this.controls;
    if (e.code === 'Space') {
      e.preventDefault();
      c.roll = true;
    } else if (e.code === 'KeyR') c.reload = true;
    else if (e.code === 'KeyE' || e.code === 'KeyF') c.use = true;
    else if (e.code === 'KeyH' || e.code === 'KeyQ') c.heal = true;
    else if (e.code === 'KeyC' || e.code === 'ControlLeft') c.crouch = true;
    else if (e.code === 'KeyG') c.talk = true;
    else if (e.code === 'Tab') {
      e.preventDefault();
      this.onButton?.('bag');
    } else if (e.code === 'Escape' || e.code === 'KeyP') this.onButton?.('menu');
  }

  /** Asks for the tilt sensor, where the browser wants to be asked. */
  public async allowTilt(): Promise<boolean> {
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!D) return false;
    if (typeof D.requestPermission !== 'function') return true;
    try {
      return (await D.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }

  private tilted(e: DeviceOrientationEvent): void {
    if (!this.active || !options.gyro || e.beta === null || e.gamma === null) {
      this.tilt = null;
      return;
    }
    if (this.tilt) {
      const db = e.beta - this.tilt.b;
      const dg = e.gamma - this.tilt.g;
      if (Math.abs(db) < 20 && Math.abs(dg) < 20) {
        const turn = (screen.orientation?.angle ?? 0) % 360;
        const s = this.controls.aim ? 0.021 : 0.0075;
        const [x, y] = turn === 90 ? [db, -dg] : turn === 270 ? [-db, dg] : turn === 180 ? [-dg, -db] : [dg, db];
        this.look.x += x * s;
        this.look.y += y * s;
      }
    }
    this.tilt = { b: e.beta, g: e.gamma };
  }

  private gamepad(dt: number): { x: number; y: number; fire: boolean; aim: boolean; sprint: boolean } | null {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    if (!p) return null;
    const ax = (i: number) => (Math.abs(p.axes[i] ?? 0) > 0.13 ? p.axes[i] : 0);
    const on = p.buttons.map((b) => b.pressed || b.value > 0.3);
    const hit = (i: number) => on[i] && !this.pad[i];
    const c = this.controls;
    if (hit(1)) c.roll = true;
    if (hit(2)) {
      c.reload = true;
      c.use = true;
    }
    if (hit(0)) c.use = true;
    if (hit(3) || hit(12)) c.heal = true;
    if (hit(11) || hit(13)) c.crouch = true;
    if (hit(14) || hit(15)) c.talk = true;
    if (hit(8)) this.onButton?.('bag');
    if (hit(9)) this.onButton?.('menu');
    this.pad = on;
    const rx = ax(2);
    const ry = ax(3);
    const curve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.7;
    this.look.x += curve(rx) * 3.1 * dt;
    this.look.y -= curve(ry) * 2.2 * dt;
    if (on.some(Boolean) || ax(0) || ax(1) || rx || ry) this.padUsed = true;
    return this.padUsed ? { x: ax(0), y: -ax(1), fire: on[7], aim: on[6], sprint: on[10] } : null;
  }

  // ------------------------------------------------------------------ every frame

  /** Brings the wishes up to date. Call before the raid's step. */
  public poll(dt: number): Controls {
    const c = this.controls;
    if (!this.active) return Object.assign(c, noControls());
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.stick.active) {
      const d = Math.hypot(this.stick.dx, this.stick.dy) / STICK;
      const s = d < 0.12 ? 0 : Math.min(1, (d - 0.12) / 0.78) / d;
      x = (this.stick.dx / STICK) * s;
      y = (-this.stick.dy / STICK) * s;
      const ahead = d > 0.93 && y > 0.72;
      this.pushed = ahead ? this.pushed + dt : 0;
      sprint = ahead && (options.autoSprint ? this.pushed > 0.28 : Math.hypot(this.stick.dx, this.stick.dy) >= STICK * 0.99 && this.pushed > 0.7);
    }
    const g = this.gamepad(dt);
    if (g && (g.x || g.y)) {
      x = g.x;
      y = g.y;
      sprint = g.sprint || (options.autoSprint && Math.hypot(g.x, g.y) > 0.95 && g.y > 0.7);
    }
    c.moveX = x;
    c.moveY = y;
    c.sprint = sprint;
    const held = [...this.fingers.values()];
    c.fire = this.mouse.fire || !!g?.fire || held.some((f) => f.role === 'fire');
    c.aim = this.aimOn || this.mouse.aim || !!g?.aim;
    c.lookX = this.look.x;
    c.lookY = this.look.y;
    this.look.x = this.look.y = 0;
    return c;
  }

  /** Forgets the taps that have been answered. Call after the raid's step. */
  public done(): void {
    const c = this.controls;
    c.crouch = c.roll = c.reload = c.heal = c.use = c.talk = false;
    c.lookX = c.lookY = 0;
  }
}
