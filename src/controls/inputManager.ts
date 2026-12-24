export interface InputState {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (forward positive)
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  crouch: boolean;
  firing: boolean;
  ads: boolean;
  dodgePressed: boolean;
  reloadPressed: boolean;
  magCheckPressed: boolean;
  interactPressed: boolean;
  medPressed: boolean;
  cycleAmmoPressed: boolean;
  trucePressed: boolean;
}

export type DeviceFormFactor = 'fold-unfolded' | 'fold-cover' | 'desktop';

export function detectFormFactor(): DeviceFormFactor {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (!coarse && w >= 1024) return 'desktop';
  if (aspect < 0.72) return 'fold-cover';
  return 'fold-unfolded';
}

export class InputManager {
  public state: InputState = {
    moveX: 0,
    moveZ: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
    crouch: false,
    firing: false,
    ads: false,
    dodgePressed: false,
    reloadPressed: false,
    magCheckPressed: false,
    interactPressed: false,
    medPressed: false,
    cycleAmmoPressed: false,
    trucePressed: false
  };

  public gyroEnabled = false;
  public touchSensitivity = 0.0046;
  public mouseSensitivity = 0.0022;
  private keys = new Set<string>();
  private canvas: HTMLCanvasElement;
  private active = false;

  // Touch state
  private stickPointerId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  public stickVisual = { active: false, ox: 0, oy: 0, dx: 0, dy: 0 };
  private lookPointerId: number | null = null;
  private lastLookPos = { x: 0, y: 0 };

  // Gyro tracking
  private lastBeta: number | null = null;
  private lastGamma: number | null = null;

  // Gamepad previous button state for edge triggers
  private prevGpButtons: boolean[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindKeyboardAndMouse();
    this.bindGyro();
  }

  public setActive(v: boolean): void {
    this.active = v;
    if (!v) {
      this.keys.clear();
      this.state.firing = false;
      this.state.ads = false;
      this.state.moveX = 0;
      this.state.moveZ = 0;
      this.stickPointerId = null;
      this.lookPointerId = null;
      this.stickVisual.active = false;
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
    }
  }

  public requestDesktopPointerLock(): void {
    if (detectFormFactor() === 'desktop' && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock?.();
    }
  }

  public async toggleGyro(): Promise<boolean> {
    if (this.gyroEnabled) {
      this.gyroEnabled = false;
      this.lastBeta = null;
      this.lastGamma = null;
      return false;
    }
    const devOri = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }
    this.gyroEnabled = true;
    this.lastBeta = null;
    this.lastGamma = null;
    return true;
  }

  private bindGyro(): void {
    window.addEventListener('deviceorientation', (e) => {
      if (!this.active || !this.gyroEnabled || e.beta === null || e.gamma === null) return;
      if (this.lastBeta !== null && this.lastGamma !== null) {
        const dBeta = e.beta - this.lastBeta;
        const dGamma = e.gamma - this.lastGamma;
        if (Math.abs(dBeta) < 25 && Math.abs(dGamma) < 25) {
          const scale = this.state.ads ? 0.011 : 0.004;
          this.state.lookDeltaX += dGamma * scale;
          this.state.lookDeltaY -= dBeta * scale;
        }
      }
      this.lastBeta = e.beta;
      this.lastGamma = e.gamma;
    });
  }

  private bindKeyboardAndMouse(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const code = e.code;
      this.keys.add(code);
      if (code === 'Space') {
        e.preventDefault();
        this.state.dodgePressed = true;
      }
      if (code === 'KeyR') this.state.reloadPressed = true;
      if (code === 'KeyT') this.state.magCheckPressed = true;
      if (code === 'KeyF' || code === 'KeyE') this.state.interactPressed = true;
      if (code === 'KeyH') this.state.medPressed = true;
      if (code === 'KeyQ') this.state.cycleAmmoPressed = true;
      if (code === 'KeyG') this.state.trucePressed = true;
      if (code === 'KeyC') this.state.crouch = !this.state.crouch;
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === this.canvas) {
        this.state.lookDeltaX += e.movementX * this.mouseSensitivity;
        this.state.lookDeltaY += e.movementY * this.mouseSensitivity;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (detectFormFactor() === 'desktop' && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock?.();
      }
      if (e.button === 0) this.state.firing = true;
      if (e.button === 2) this.state.ads = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.state.firing = false;
      if (e.button === 2) this.state.ads = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public attachTouchZones(stickEl: HTMLElement, lookEl: HTMLElement): void {
    const maxR = 46;
    stickEl.addEventListener('pointerdown', (e) => {
      if (!this.active || this.stickPointerId !== null) return;
      e.preventDefault();
      stickEl.setPointerCapture(e.pointerId);
      this.stickPointerId = e.pointerId;
      this.stickOrigin = { x: e.clientX, y: e.clientY };
      this.stickVisual = { active: true, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
    });

    stickEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      const rawX = e.clientX - this.stickOrigin.x;
      const rawY = e.clientY - this.stickOrigin.y;
      const dist = Math.hypot(rawX, rawY);
      const clamped = Math.min(dist, maxR);
      const ang = Math.atan2(rawY, rawX);
      const dx = Math.cos(ang) * clamped;
      const dy = Math.sin(ang) * clamped;
      this.stickVisual.dx = dx;
      this.stickVisual.dy = dy;
      this.state.moveX = dx / maxR;
      this.state.moveZ = -dy / maxR;
      this.state.sprint = dist > maxR * 0.88 && this.state.moveZ > 0.55;
    });

    const releaseStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      this.stickPointerId = null;
      this.stickVisual.active = false;
      this.state.moveX = 0;
      this.state.moveZ = 0;
      this.state.sprint = false;
    };
    stickEl.addEventListener('pointerup', releaseStick);
    stickEl.addEventListener('pointercancel', releaseStick);

    // Look Touch Zone
    lookEl.addEventListener('pointerdown', (e) => {
      if (!this.active || this.lookPointerId !== null) return;
      e.preventDefault();
      lookEl.setPointerCapture(e.pointerId);
      this.lookPointerId = e.pointerId;
      this.lastLookPos = { x: e.clientX, y: e.clientY };
    });

    lookEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this.lastLookPos.x;
      const dy = e.clientY - this.lastLookPos.y;
      this.lastLookPos = { x: e.clientX, y: e.clientY };
      const adsScale = this.state.ads ? 0.55 : 1.0;
      this.state.lookDeltaX += dx * this.touchSensitivity * adsScale;
      this.state.lookDeltaY += dy * this.touchSensitivity * adsScale;
    });

    const releaseLook = (e: PointerEvent) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    lookEl.addEventListener('pointerup', releaseLook);
    lookEl.addEventListener('pointercancel', releaseLook);
  }

  public pollFrame(dt: number): void {
    if (!this.active) return;

    // Keyboard movement (only overrides when touch stick is idle)
    if (this.stickPointerId === null) {
      let mx = 0;
      let mz = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      const len = Math.hypot(mx, mz);
      this.state.moveX = len > 0 ? mx / len : 0;
      this.state.moveZ = len > 0 ? mz / len : 0;
      this.state.sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    }

    // Gamepad API Support (Xbox / PS5 / Backbone / GameSir on Fold 7!)
    const pads = navigator.getGamepads?.() ?? [];
    const gp = pads.find((p) => p && p.connected);
    if (gp) {
      const dz = 0.14;
      const lx = Math.abs(gp.axes[0] || 0) > dz ? gp.axes[0] : 0;
      const ly = Math.abs(gp.axes[1] || 0) > dz ? gp.axes[1] : 0;
      const rx = Math.abs(gp.axes[2] || 0) > dz ? gp.axes[2] : 0;
      const ry = Math.abs(gp.axes[3] || 0) > dz ? gp.axes[3] : 0;

      if (Math.hypot(lx, ly) > 0) {
        this.state.moveX = lx;
        this.state.moveZ = -ly;
      }
      if (Math.hypot(rx, ry) > 0) {
        const mult = (this.state.ads ? 1.35 : 2.65) * dt;
        this.state.lookDeltaX += rx * mult;
        this.state.lookDeltaY += ry * mult;
      }

      const pressed = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
      const justPressed = (idx: number) => pressed(idx) && !this.prevGpButtons[idx];

      if (gp.buttons[7]?.value > 0.25) this.state.firing = true;
      else if (this.prevGpButtons[7]) this.state.firing = false;

      if (gp.buttons[6]?.value > 0.25) this.state.ads = true;
      else if (this.prevGpButtons[6]) this.state.ads = false;

      if (pressed(10)) this.state.sprint = true;
      if (justPressed(1)) this.state.dodgePressed = true; // B / Circle
      if (justPressed(2)) {
        this.state.reloadPressed = true; // X / Square
        this.state.interactPressed = true;
      }
      if (justPressed(3)) this.state.cycleAmmoPressed = true; // Y / Triangle
      if (justPressed(12)) this.state.medPressed = true; // D-pad Up
      if (justPressed(13)) this.state.trucePressed = true; // D-pad Down
      if (justPressed(14)) this.state.magCheckPressed = true; // D-pad Left

      this.prevGpButtons = gp.buttons.map((b) => b.pressed || b.value > 0.25);
    }
  }

  public consumeOneShots(): void {
    this.state.lookDeltaX = 0;
    this.state.lookDeltaY = 0;
    this.state.dodgePressed = false;
    this.state.reloadPressed = false;
    this.state.magCheckPressed = false;
    this.state.interactPressed = false;
    this.state.medPressed = false;
    this.state.cycleAmmoPressed = false;
    this.state.trucePressed = false;
  }
}
