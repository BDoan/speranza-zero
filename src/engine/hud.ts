import * as THREE from 'three';
import { Target, Team } from '../combat/targets';
import { MedId } from './player';

export interface Marker {
  kind: 'lift' | 'liftcoming' | 'liftopen' | 'pod';
  name: string;
  text: string;
  dist: number;
  /** 0 = ahead, positive = to the right. */
  angle: number;
  at: THREE.Vector3;
  /** Place on the screen, 0..1; null when it is behind the camera. */
  screen?: { x: number; y: number } | null;
}

export interface Caption {
  who: Target;
  name: string;
  text: string;
  team: Team;
  left: number;
  screen: { x: number; y: number } | null;
}

const v = new THREE.Vector3();

/** Everything the raid screen shows, renewed every frame. */
export class HudState {
  public phase: 'down' | 'raid' | 'up' | 'dead' = 'down';
  public title: { name: string; sub: string; age: number } | null = null;
  public hp = 1;
  public shield = 1;
  public bleed = 0;
  public leg = false;
  public stamina = 1;
  public mag = 0;
  public magCap = 0;
  public reserve = 0;
  public reload = 0;
  public weapon = '';
  public aim = 0;
  public scoped = false;
  public on = false;
  /** Radius of the circle shots land in, as a share of half the screen's height. */
  public spread = 0;
  /** What an unusual gun has built up: barrels that turn, a charge, bells in a row. */
  public gauge: { kind: 'spin' | 'charge' | 'rings'; v: number } | null = null;
  public left = 0;
  public yaw = 0;
  public crouched = false;
  public hidden = false;
  public med: { id: MedId; label: string; n: number; urgent: boolean } | null = null;
  public task: { label: string; share: number } | null = null;
  public prompt: { label: string; kind: string } | null = null;
  public bag = { n: 0, cap: 0, worth: 0 };
  public talk = false;
  public frost = 0;
  public shelter: string | null = null;
  public hits: { angle: number; age: number; hard: number }[] = [];
  public grenades: { angle: number; left: number }[] = [];
  public notices: { angle: number; level: number; fight: boolean }[] = [];
  public target: { name: string; hp: number; shield: number; team: Team } | null = null;
  public markers: Marker[] = [];
  public goal: { text: string; hot: boolean } | null = null;
  public captions: Caption[] = [];
  /** Money picked up, shown for a moment. */
  public gained = 0;
  public gainAge = 9;
  /** Asks the screen to shut open sheets. */
  public closeAll = false;

  public caption(who: Target, text: string): void {
    this.captions = this.captions.filter((c) => c.who !== who);
    this.captions.push({ who, name: who.name, text, team: who.team, left: 2.4 + text.length * 0.03, screen: null });
    if (this.captions.length > 3) this.captions.shift();
  }

  public gain(n: number): void {
    this.gained = this.gainAge < 1.6 ? this.gained + n : n;
    this.gainAge = 0;
  }

  public tick(dt: number): void {
    this.gainAge += dt;
    if (this.title) {
      this.title.age += dt;
      if (this.title.age > 7.5) this.title = null;
    }
    for (const c of this.captions) c.left -= dt;
    this.captions = this.captions.filter((c) => c.left > 0);
  }

  /** Works out where things are on the screen. */
  public project(camera: THREE.PerspectiveCamera, player: Target): void {
    const put = (p: THREE.Vector3): { x: number; y: number } | null => {
      v.copy(p).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) return null;
      return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 };
    };
    for (const m of this.markers) m.screen = put(m.at);
    for (const c of this.captions) {
      if (c.who === player) c.screen = null;
      else {
        c.who.center(v);
        const at = v.clone();
        at.y = c.who.pos.y + 2.05;
        c.screen = put(at);
      }
    }
  }
}
