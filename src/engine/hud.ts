import * as THREE from 'three';
import type { Sign } from '../combat/kit';
import { Target, Team } from '../combat/targets';
import { LootItem } from '../types/game';
import { MedId } from './player';

/** Place on the screen, 0..1; null when it is behind the camera. */
type OnScreen = { x: number; y: number } | null;

export interface Marker {
  /** `mark`: the player's own, from the map. */
  kind: 'lift' | 'liftcoming' | 'liftopen' | 'liftgone' | 'pod' | 'ammo' | 'mark';
  name: string;
  text: string;
  dist: number;
  /** 0 = ahead, positive = to the right. */
  angle: number;
  /** Metres above the player's feet; below them is less than nothing. */
  up: number;
  at: THREE.Vector3;
  screen?: OnScreen;
}

/** Something that is told once. The screen takes it out of the list. */
export type News = { kind: 'item'; item: LootItem } | { kind: 'scrap'; worth: number } | { kind: 'xp'; n: number; text: string };

export interface Caption {
  who: Target;
  name: string;
  text: string;
  team: Team;
  left: number;
  screen: OnScreen;
}

/** The card of somebody new: their face as it is now, their name, and what one has to know about them. */
export interface Meeting {
  who: Target;
  name: string;
  tag: string;
  /** Above the name. */
  note: string;
  /** What their own gun is called, if they still have it. */
  gun: string;
  age: number;
  /** Seconds until the card goes. */
  long: number;
  /** Where the screen has left room for the face: left, top, width and height as shares of the whole. */
  room: { x: number; y: number; w: number; h: number } | null;
}

const v = new THREE.Vector3();

/** Everything the raid screen shows, renewed every frame. */
export class HudState {
  public phase: 'down' | 'raid' | 'up' | 'dead' = 'down';
  public title: { name: string; sub: string; age: number } | null = null;
  /** Metres above the sea while the cabin rides. */
  public height: number | null = null;
  public hp = 1;
  public shield = 1;
  /** Into how many cells the shield is divided. */
  public cells = 3;
  public bleed = 0;
  public leg = false;
  public stamina = 1;
  public mag = 0;
  public magCap = 0;
  /** Another gun still has something in it. */
  public other = false;
  public reserve = 0;
  public reload = 0;
  public weapon = '';
  /** What the gun on the back is called, if there is one. */
  public second = '';
  public aim = 0;
  public scoped = false;
  public on = false;
  /** Radius of the circle shots land in, as a share of half the screen's height. */
  public spread = 0;
  /** What an unusual gun has built up: barrels that turn, a charge, bells in a row. */
  public gauge: { kind: 'spin' | 'charge' | 'rings'; v: number } | null = null;
  /** Worn gear that does something of its own, and how far it is on the way back to it. */
  public signs: Sign[] = [];
  public left = 0;
  public yaw = 0;
  public crouched = false;
  /** Rolling would lead over something low. */
  public climb = false;
  public hidden = false;
  public med: { id: MedId; label: string; n: number; urgent: boolean } | null = null;
  public task: { label: string; share: number } | null = null;
  public prompt: { label: string; kind: string; at: THREE.Vector3; screen?: OnScreen } | null = null;
  /** Cases close by that nobody has opened. */
  public things: { at: THREE.Vector3; dist: number; screen?: OnScreen }[] = [];
  public bag = { n: 0, cap: 0, worth: 0 };
  /** The thing to throw that was brought along, by its key in the armory, and how many are left. */
  public gadget: { key: string; n: number } | null = null;
  /** What one hits with, and whether that is all that is left. */
  public melee = { key: '', dry: false };
  public talk = false;
  public frost = 0;
  public shelter: string | null = null;
  public hits: { angle: number; age: number; hard: number }[] = [];
  public grenades: { angle: number; left: number }[] = [];
  public notices: { angle: number; level: number; fight: boolean }[] = [];
  public target: { name: string; hp: number; shield: number; team: Team } | null = null;
  public markers: Marker[] = [];
  /** The lift that comes, waits or shuts its doors: how long until then, and how far that is, 0..1. */
  public goal: { state: 'coming' | 'open' | 'closing'; lift: string; left: number; share: number } | null = null;
  /** The next step for somebody who has never come home, until a lift is on its way. */
  public lead: 'case' | 'lift' | null = null;
  public captions: Caption[] = [];
  public meeting: Meeting | null = null;
  public news: News[] = [];
  /** Asks the screen to shut open sheets. */
  public closeAll = false;

  /** `long`: how many seconds it takes to say it, when it can be heard. */
  public caption(who: Target, text: string, long = 0): void {
    this.captions = this.captions.filter((c) => c.who !== who);
    this.captions.push({ who, name: who.name, text, team: who.team, left: Math.max(2.4 + text.length * 0.03, long + 0.6), screen: null });
    if (this.captions.length > 3) this.captions.shift();
  }

  public tell(n: News): void {
    this.news.push(n);
    if (this.news.length > 24) this.news.shift();
  }

  public tick(dt: number): void {
    if (this.title) {
      this.title.age += dt;
      if (this.title.age > 7.5) this.title = null;
    }
    if (this.meeting && (this.meeting.age += dt) > this.meeting.long) this.meeting = null;
    for (const c of this.captions) c.left -= dt;
    this.captions = this.captions.filter((c) => c.left > 0);
  }

  /** Works out where things are on the screen. */
  public project(camera: THREE.PerspectiveCamera, player: Target): void {
    const put = (p: THREE.Vector3): OnScreen => {
      v.copy(p).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) return null;
      return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 };
    };
    for (const m of this.markers) m.screen = put(m.at);
    for (const t of this.things) t.screen = put(t.at);
    if (this.prompt) this.prompt.screen = put(this.prompt.at);
    for (const c of this.captions) {
      if (c.who === player) c.screen = null;
      else {
        c.who.center(v);
        const at = v.clone();
        // Above the hat, however tall somebody is.
        at.y = c.who.pos.y + Math.max(2.05, (v.y - c.who.pos.y) * 1.8);
        c.screen = put(at);
      }
    }
  }
}
