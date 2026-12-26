import { options } from '../config/tuning';
import { Controls, noControls } from '../engine/player';
import { ui } from '../ui/scale';
import { Act, actOf, learn, readKeyboard } from './keys';
import { Mouse } from './mouse';

/** What the player plays with. It follows whatever was used last. */
export type Device = 'touch' | 'mouse' | 'pad';

/** A phone or a tablet, even one with a mouse beside it. */
export const HANDHELD = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
const MAC = /^Mac/.test(navigator.platform);

/** Radius of the thumb stick in CSS pixels. */
export const STICK = 54;
/** Radians for one CSS pixel of thumb travel. */
const LOOK_X = 0.0066;
const LOOK_Y = 0.0052;
/** Radians for one step of the mouse: at 800 steps to the inch a full turn takes 17 cm. */
const LOOK_MOUSE = 0.0012;
/** What a sheet over the raid does with a key: it answers it, leaves it to the browser, or has no use for it. */
export type Answer = 'used' | 'browser' | 'pass';

type Role = 'stick' | 'look' | 'fire' | 'aim' | 'toss' | 'hit' | 'tap';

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
  /** Active, but only for a walk at home. */
  private roams = false;
  public device: Device = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  public readonly mouse: Mouse;
  /** Esc comes to the game, not to the browser. */
  public hasEsc = false;
  /** Called for buttons that open something: 'bag', 'map', 'menu'. */
  public onButton: ((id: string) => void) | null = null;
  /** Asks an open sheet whether a key is for it. */
  public onAct: ((act: Act) => Answer) | null = null;
  /** The player has taken up something else to play with. */
  public onDevice: (() => void) | null = null;
  /** The game has lost the mouse or the whole window in the middle of a raid. */
  public onLost: (() => void) | null = null;
  private fingers = new Map<number, Finger>();
  /** Keys and buttons of the mouse that are down, and what they do. */
  private keys = new Map<string, Act>();
  /** Sprinting from one press of the key to the next. */
  private run = false;
  /** THROW was pressed: however short that was, it counts. */
  private flick = false;
  /** The same for HIT. */
  private swat = false;
  /** What was held ready to be thrown has to be put away. */
  private slip = false;
  private pad: boolean[] = [];
  private padUsed = false;
  private look = { x: 0, y: 0 };
  /** How far the mouse has gone while something else was in use. */
  private stray = 0;
  private tilt: { b: number; g: number } | null = null;
  private pushed = 0;
  private calmUntil = 0;
  /** When the wheel of the mouse was last turned. */
  private wheelAt = 0;

  constructor(holder: HTMLElement) {
    this.mouse = new Mouse(holder);
    this.mouse.onMove = (dx, dy) => {
      if (!this.active || this.device !== 'mouse') return;
      const k = LOOK_MOUSE * options.mouse;
      this.look.x += dx * k;
      this.look.y -= dy * k * (options.mouseFlip ? -1 : 1);
    };
    this.mouse.onLost = () => this.lost();
    window.addEventListener('keydown', (e) => this.key(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('mousedown', (e) => this.click(e, true));
    window.addEventListener('mouseup', (e) => this.click(e, false));
    window.addEventListener('wheel', (e) => this.wheel(e), { passive: true });
    window.addEventListener('contextmenu', (e) => this.active && e.preventDefault());
    window.addEventListener('blur', () => this.lost());
    const watch = { capture: true, passive: true };
    window.addEventListener('pointerdown', (e) => this.take(e.pointerType === 'mouse' ? 'mouse' : 'touch'), watch);
    window.addEventListener('pointermove', (e) => this.nudged(e), watch);
    if (import.meta.env.MODE !== 'page') window.addEventListener('deviceorientation', (e) => this.tilted(e));
    void readKeyboard();
  }

  /** `roams`: at home, where the mouse stays free for the menus. */
  public setActive(on: boolean, roams = false): void {
    this.active = on;
    this.roams = on && roams;
    this.aimOn = false;
    this.release();
    if (on && !roams) this.grab();
    else this.mouse.free();
  }

  /** The raid needs the mouse: from now on it turns the view. */
  public grab(): void {
    if (this.device === 'mouse') this.mouse.grab();
  }

  /** True while the raid cannot go on because the browser still has the mouse. */
  public get away(): boolean {
    return this.active && !this.roams && this.device === 'mouse' && this.mouse.away;
  }

  /** On a full screen some browsers leave Esc to the game. Holding it down still leaves the full screen. */
  public async keepEsc(): Promise<void> {
    if (HANDHELD) return;
    try {
      const { keyboard } = navigator as unknown as { keyboard?: { lock?(keys: string[]): Promise<void> } };
      if (!keyboard?.lock) return;
      await keyboard.lock(['Escape']);
      this.hasEsc = true;
    } catch {
      // Then Esc gives back the mouse and the window at once.
    }
  }

  /** The window is about to change its size: what it loses in the next moment the player has not given up. */
  public calm(): void {
    this.calmUntil = performance.now() + 1500;
  }

  private lost(): void {
    this.release();
    if (!this.active || this.roams || this.device === 'touch') return;
    if (performance.now() < this.calmUntil) this.grab();
    else this.onLost?.();
  }

  private take(to: Device): void {
    this.stray = 0;
    if (to === this.device) return;
    this.device = to;
    this.release();
    this.onDevice?.();
  }

  /** A mouse that is pushed on purpose is in use again; the trembling of a table is not enough. */
  private nudged(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || this.device === 'mouse') return;
    this.stray += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (this.stray > 60) this.take('mouse');
  }

  /** Lets go of everything, as when the game loses the screen. */
  public release(): void {
    this.fingers.forEach((f) => f.el?.classList.remove('down'));
    this.fingers.clear();
    this.keys.clear();
    this.run = this.flick = this.swat = false;
    this.slip ||= !!this.controls.toss;
    this.look.x = this.look.y = 0;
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
    if (!this.active || e.pointerType === 'mouse') return;
    e.preventDefault();
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-b]');
    try {
      layer.setPointerCapture(e.pointerId);
    } catch {
      // The finger has already left.
    }
    const f: Finger = { role: 'look', id: '', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, down: e.timeStamp, el };
    if (el) {
      f.id = el.dataset.b!;
      f.role = f.id === 'fire' || f.id === 'aim' || f.id === 'toss' || f.id === 'hit' ? f.id : 'tap';
      el.classList.add('down');
      this.press(f.id);
    } else {
      const side = options.leftHanded ? window.innerWidth - e.clientX : e.clientX;
      const taken = [...this.fingers.values()].some((o) => o.role === 'stick');
      if (side < window.innerWidth * 0.44 && !taken) {
        f.role = 'stick';
        Object.assign(this.stick, { active: true, ox: e.clientX / ui.k, oy: e.clientY / ui.k, dx: 0, dy: 0 });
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
      let x = e.clientX / ui.k - this.stick.ox;
      let y = e.clientY / ui.k - this.stick.oy;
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
    else if (id === 'swap') c.swap = true;
    else if (id === 'toss') this.flick = true;
    else if (id === 'hit') this.swat = true;
    else if (id === 'heal') c.heal = true;
    else if (id === 'use') c.use = true;
    else if (id === 'talk') c.talk = true;
    else if (id !== 'fire') this.onButton?.(id);
  }

  // ------------------------------------------------------------------ keys and the buttons of the mouse

  private key(e: KeyboardEvent): void {
    // Keyboards on glass have no codes. With Cmd held it is the turn of the browser.
    if (!e.code || e.metaKey) return;
    learn(e);
    const act = this.means(e.code);
    if (act || !HANDHELD) this.take('mouse');
    if (!this.active || (e.target as HTMLElement).closest?.('input, textarea')) return;
    // Letters would open the search of some browsers.
    const letter = e.key.length === 1 && !e.ctrlKey && !e.altKey;
    if (!act || e.repeat) {
      if (act || letter) e.preventDefault();
      return;
    }
    // The Esc that gave the mouse back has already opened the menu.
    if (e.code === 'Escape' && performance.now() - this.mouse.lostAt < 300) return;
    if (this.strike(e.code, act)) e.preventDefault();
    if (this.away) this.grab();
  }

  private means(code: string): Act | null {
    const act = actOf(code);
    if (act || code !== 'ControlLeft') return act;
    // Many hands look for Ctrl to crouch. It helps where Ctrl and W together do not shut the page: on a Mac, and in Chromium on a full screen.
    return MAC || ('keyboard' in navigator && window.matchMedia('(display-mode: fullscreen)').matches) ? 'crouch' : null;
  }

  private click(e: MouseEvent, down: boolean): void {
    if (!this.active || this.device !== 'mouse') return;
    // The side buttons would leave the page.
    if (e.button > 2) e.preventDefault();
    const code = `Mouse${e.button}`;
    if (!down) {
      this.keys.delete(code);
      return;
    }
    if (!this.mouse.held && !(this.mouse.loose && (e.target as HTMLElement).closest?.('.pads'))) return;
    e.preventDefault();
    const act = actOf(code);
    if (act) this.strike(code, act);
  }

  /** The wheel takes the other gun, once for every turn of it. */
  private wheel(e: WheelEvent): void {
    if (!this.active || !this.mouse.held) return;
    if (e.timeStamp - this.wheelAt > 250) this.controls.swap = true;
    this.wheelAt = e.timeStamp;
  }

  /** A key goes down. False when it is left to the browser. */
  private strike(code: string, act: Act): boolean {
    const answer = this.onAct?.(act) ?? 'pass';
    if (answer !== 'pass') return answer === 'used';
    this.keys.set(code, act);
    const c = this.controls;
    if (act === 'aim') this.aimOn = options.aimKey === 'tap' && !this.aimOn;
    else if (act === 'sprint') this.run = !this.run;
    else if (act === 'crouch') c.crouch = options.crouchKey === 'tap';
    else if (act === 'toss') this.flick = true;
    else if (act === 'hit') this.swat = true;
    else if (act === 'roll' || act === 'reload' || act === 'swap' || act === 'use' || act === 'talk' || act === 'heal') c[act] = true;
    else if (act === 'bag' || act === 'map' || act === 'menu') this.onButton?.(act);
    else if (act !== 'fire' && act !== 'ahead' && act !== 'back' && act !== 'left' && act !== 'right') c.med = act;
    return true;
  }

  private holds(act: Act): boolean {
    for (const a of this.keys.values()) if (a === act) return true;
    return false;
  }

  // ------------------------------------------------------------------ tilting, gamepad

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

  private gamepad(dt: number): { x: number; y: number; fire: boolean; aim: boolean; toss: boolean; hit: boolean; sprint: boolean } | null {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    if (!p) return null;
    const ax = (i: number) => (Math.abs(p.axes[i] ?? 0) > 0.13 ? p.axes[i] : 0);
    const on = p.buttons.map((b) => b.pressed || b.value > 0.3);
    const hit = (i: number) => on[i] && !this.pad[i];
    const c = this.controls;
    if (!HANDHELD && (on.some(Boolean) || Math.abs(p.axes[0] ?? 0) + Math.abs(p.axes[1] ?? 0) > 0.4)) this.take('pad');
    // In a sheet A takes all and B goes back.
    if (hit(1) && this.onAct?.('menu') !== 'used') c.roll = true;
    if (hit(2)) {
      c.reload = true;
      c.use = true;
    }
    if (hit(0) && this.onAct?.('use') !== 'used') c.use = true;
    if (hit(3) || hit(12)) c.heal = true;
    if (hit(4)) c.swap = true;
    if (hit(13)) c.crouch = true;
    if (hit(14)) c.talk = true;
    if (hit(15)) this.onButton?.('map');
    if (hit(8)) this.onButton?.('bag');
    if (hit(9)) this.onButton?.('menu');
    this.pad = on;
    const rx = ax(2);
    const ry = ax(3);
    const curve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.7;
    this.look.x += curve(rx) * 3.1 * dt;
    this.look.y -= curve(ry) * 2.2 * dt;
    if (on.some(Boolean) || ax(0) || ax(1) || rx || ry) this.padUsed = true;
    return this.padUsed ? { x: ax(0), y: -ax(1), fire: on[7], aim: on[6], toss: on[5], hit: on[11], sprint: on[10] } : null;
  }

  // ------------------------------------------------------------------ every frame

  /** Brings the wishes up to date. Call before the raid's step. */
  public poll(dt: number): Controls {
    const c = this.controls;
    if (!this.active) return Object.assign(c, noControls());
    const key = (act: Act): number => (this.holds(act) ? 1 : 0);
    let x = key('right') - key('left');
    let y = key('ahead') - key('back');
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    // Standing still ends a sprint that was tapped.
    if (y <= 0) this.run = false;
    let sprint = options.sprintKey === 'tap' ? this.run : key('sprint') > 0;
    let eager = options.sprintKey === 'always';
    this.mouse.edges(dt);
    if (this.stick.active) {
      const d = Math.hypot(this.stick.dx, this.stick.dy) / STICK;
      const s = d < 0.12 ? 0 : Math.min(1, (d - 0.12) / 0.78) / d;
      x = (this.stick.dx / STICK) * s;
      y = (-this.stick.dy / STICK) * s;
      const ahead = d > 0.93 && y > 0.72;
      this.pushed = ahead ? this.pushed + dt : 0;
      sprint = ahead && (options.autoSprint ? this.pushed > 0.28 : Math.hypot(this.stick.dx, this.stick.dy) >= STICK * 0.99 && this.pushed > 0.7);
      eager = options.autoSprint;
    }
    const g = this.gamepad(dt);
    if (g && (g.x || g.y)) {
      x = g.x;
      y = g.y;
      sprint = g.sprint || (options.autoSprint && Math.hypot(g.x, g.y) > 0.95 && g.y > 0.7);
      eager = options.autoSprint;
    }
    c.moveX = x;
    c.moveY = y;
    c.sprint = sprint;
    c.eager = eager;
    const held = [...this.fingers.values()];
    c.fire = this.holds('fire') || !!g?.fire || held.some((f) => f.role === 'fire');
    c.aim = this.aimOn || (options.aimKey === 'hold' && this.holds('aim')) || !!g?.aim;
    const ready = this.flick || this.holds('toss') || !!g?.toss || held.some((f) => f.role === 'toss');
    c.toss = ready || (this.slip ? null : false);
    c.hit = this.swat || this.holds('hit') || !!g?.hit || held.some((f) => f.role === 'hit');
    this.flick = this.swat = this.slip = false;
    c.mouse = this.device === 'mouse';
    c.low = c.mouse && options.crouchKey === 'hold' ? this.holds('crouch') : null;
    c.lookX = this.look.x;
    c.lookY = this.look.y;
    this.look.x = this.look.y = 0;
    return c;
  }

  /** While the raid waits a gamepad can still take over, and shut the menu that it has opened. */
  public rest(): void {
    if (this.active) this.gamepad(0);
    this.done();
  }

  /** Forgets the taps that have been answered. Call after the raid's step. */
  public done(): void {
    const c = this.controls;
    c.crouch = c.roll = c.reload = c.swap = c.heal = c.use = c.talk = false;
    c.med = null;
    c.lookX = c.lookY = 0;
  }
}
