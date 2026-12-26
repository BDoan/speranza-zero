// A simple player for testing: walks to cases, fights what it sees the way a person with average thumbs
// would, heals, calls a lift and rides up. Used to balance the raid without a phone.
import * as THREE from 'three';
import { Foe } from '../src/ai/foe';
import { GUNS } from '../src/combat/ballistics';
import { enemies } from '../src/combat/targets';
import { Controls } from '../src/engine/player';
import { Raid } from '../src/engine/raid';
import { cells } from '../src/systems/stashGrid';
import { Lift } from '../src/world/lift';
import { LootBox } from '../src/world/loot';

const eye = new THREE.Vector3();
const at = new THREE.Vector3();

export interface BotSkill {
  /** Seconds before it reacts to someone new. */
  react: number;
  /** Radians per second it can turn while tracking. */
  turn: number;
  /** How far off its aim wanders, radians. */
  sway: number;
  /** Looks for cover when hurt. */
  careful: boolean;
}

export const AVERAGE: BotSkill = { react: 0.45, turn: 2.6, sway: 0.055, careful: true };
export const ROOKIE: BotSkill = { react: 0.9, turn: 1.7, sway: 0.11, careful: false };

const clearTo = (r: Raid, f: Foe): boolean => {
  const p = r.player.pos;
  f.center(at);
  return r.solids.clear(p.x, p.y + 1.2, p.z, at.x, at.y, at.z);
};

export class Bot {
  public goal = 'loot';
  /** The lift it wants to go home with. */
  private ride: Lift | null = null;
  public log: string[] = [];
  public stats = { shots: 0, fights: 0, fightTime: 0, taken: 0, crowd: 0 };
  /** Quiet seconds before each fight. */
  public gaps: number[] = [];
  private quiet = 0;
  private way: THREE.Vector3[] = [];
  private to = new THREE.Vector3();
  private wait = 0;
  private seen = new Map<number, number>();
  private side = 1;
  private sideFor = 0;
  private wobble = 0;
  private stuck = 0;
  private last = new THREE.Vector3();
  private fighting = 0;
  private done = new Set<string>();
  private lastHp = 0;
  private idle = 0;
  private aimBox: LootBox | undefined;
  private front = new THREE.Vector3();
  /** Seconds it has stood before a wall wishing it could get at somebody, and whom it leaves alone until when. */
  private vain = 0;
  private later = new Map<number, number>();
  /** Seconds it still holds what it is about to throw, and until it thinks of it again. */
  private holds = 0;
  private bored = 5;

  constructor(
    private skill: BotSkill = AVERAGE,
    /** Seconds after which it heads for a lift. */
    private leaveAt = 300
  ) {}

  public think(r: Raid, c: Controls, dt: number): void {
    const p = r.player;
    c.moveX = c.moveY = 0;
    c.fire = c.aim = c.sprint = c.toss = c.hit = false;
    if (!p.alive || r.hud.phase !== 'raid') return;
    const hp = p.hp + p.shield;
    if (hp < this.lastHp - 0.5) this.stats.taken += this.lastHp - hp;
    this.lastHp = hp;
    p.center(eye);
    eye.y = p.pos.y + 1.55;

    // Who is there to fight?
    let foe: Foe | null = null;
    let best = Infinity;
    for (const f of r.foes) {
      if (!f.alive || !enemies(f.team, 'player') || (this.later.get(f.id) ?? 0) > r.time) continue;
      f.aimAt(at);
      const d = at.distanceTo(eye);
      if (d > 62) continue;
      const clear = r.solids.clear(eye.x, eye.y, eye.z, at.x, at.y, at.z);
      const angle = Math.abs(this.turnTo(p.yaw, eye, at));
      let s = this.seen.get(f.id) ?? 0;
      s = clear && (angle < 0.7 || d < 12 || f.track?.target === p) ? s + dt : Math.max(0, s - dt * 0.5);
      this.seen.set(f.id, Math.min(s, 1));
      if (s < this.skill.react || !clear) continue;
      const atMe = f.track?.target === p && f.mode === 'fight';
      // Picks its fights: far ones and the big one only when they come for it.
      if (f.maxHp > 2600 || (!atMe && (d > 34 || p.shield < 40))) continue;
      const score = d + angle * 10 + (atMe ? -12 : 0);
      if (score < best) {
        best = score;
        foe = f;
      }
    }

    if (foe) this.fighting = 2.5;
    this.fighting -= dt;
    let heat = 0;
    for (const f of r.foes) if (f.alive && f.mode === 'fight' && f.track?.target === p && f.pos.distanceTo(p.pos) < 50) heat++;
    this.stats.crowd = Math.max(this.stats.crowd, heat);
    if (heat) {
      if (this.quiet > 6) {
        this.stats.fights++;
        this.gaps.push(Math.round(this.quiet));
      }
      this.quiet = 0;
      this.stats.fightTime += dt;
    } else this.quiet += dt;

    // Grenades first.
    const g = r.hud.grenades[0];
    if (g && !p.busy) {
      const away = p.yaw - g.angle + Math.PI;
      this.moveTo(c, p.yaw, away);
      if (g.left < 1.1) c.roll = true;
      return;
    }

    // The way home comes before the last fight.
    const open = r.lifts.find((l) => l.state === 'open' || l.state === 'closing');
    if (this.goal === 'lift' && open && open.center.distanceTo(p.pos) < 24 && !p.busy) {
      this.walk(r, c, open.car.position, dt);
      return;
    }

    if (foe) {
      foe.aimAt(at);
      const d = at.distanceTo(eye);
      this.wobble += dt;
      const swayX = Math.sin(this.wobble * 2.3) * this.skill.sway + Math.sin(this.wobble * 5.1) * this.skill.sway * 0.5;
      const swayY = Math.cos(this.wobble * 2.9) * this.skill.sway * 0.7;
      const dy = this.turnTo(p.yaw, eye, at) + swayX * 0.35;
      const want = Math.atan2(at.y - eye.y, Math.hypot(at.x - eye.x, at.z - eye.z));
      const dp = want - p.pitch + swayY * 0.35;
      const m = this.skill.turn * dt;
      c.lookX = THREE.MathUtils.clamp(dy * 0.16, -m, m);
      c.lookY = THREE.MathUtils.clamp(dp * 0.16, -m, m);
      c.aim = d > 6 && Math.abs(dy) < 0.5;
      // Nobody wastes two barrels, or a lightning, on somebody across the yard.
      const g = GUNS[p.loadout.weapon.platform];
      // A lamp has to be held until it is bright: the trigger stays down while the aim still finds its way.
      const near = g.fires === 'beam' && p.spun < 0.9 ? 0.4 : 0.05;
      c.fire = !p.assist.held && (p.assist.on || (Math.abs(dy) < near && Math.abs(dp) < near)) && d < g.auto * 1.15;
      if (c.fire) this.stats.shots += dt;
      // Whoever is close gets the pan, and so does everybody once there is nothing left to shoot with.
      c.hit = d < 2.4 || (r.melee.dry && d < 4.2);
      this.bored -= dt;
      if (this.bored < 0 && r.gadgets.left && !p.busy && !p.isReloading && d > 5 && d < 17 && Math.abs(dy) < 0.15) {
        this.holds = 0.5;
        this.bored = 7 + Math.random() * 8;
      }
      if (this.holds > 0 || r.gadgets.throwing) {
        c.fire = c.aim = false;
        c.toss = (this.holds -= dt) > 0;
        return;
      }
      if (p.mag === 0 && g.rolls && p.reserve > 0) c.roll = true;
      else if (p.mag === 0 && !p.isReloading) c.reload = true;
      this.sideFor -= dt;
      if (this.sideFor <= 0) {
        this.sideFor = 0.8 + Math.random() * 1.4;
        this.side = Math.random() < 0.5 ? -1 : 1;
      }
      const weak = this.skill.careful && p.shield < 15 && p.hp < 75;
      if (weak) {
        this.hide(r, c, foe);
        if (!p.task && (d > 11 || !clearTo(r, foe)) && p.nextMed()) c.heal = true;
        return;
      }
      c.moveX = this.side * 0.8;
      // As far away as its gun likes to be.
      const like = r.melee.dry ? 1.6 : g.foe.like;
      c.moveY = d > like + Math.min(8, like * 0.5) ? 1 : d < like * 0.56 ? -0.8 : 0;
      this.vain = !c.fire && p.pos.distanceTo(this.last) < 0.03 ? this.vain + dt : 0;
      this.last.copy(p.pos);
      if (this.vain > 2) this.later.set(foe.id, r.time + 25);
      return;
    }

    if (p.task) return;
    if ((p.bleed > 0 || p.hp < 70) && this.fighting <= 0 && p.nextMed()) {
      c.heal = true;
      return;
    }
    if (p.mag < p.stats.magCapacity * 0.5 && !p.isReloading && p.reserve > 0) c.reload = true;

    // Nearly out of rounds: to the next crate.
    const crate = p.arms.low && this.goal === 'loot' ? r.ammo.closest(p.pos) : null;
    if (crate) {
      if (crate.pos.distanceTo(p.pos) < 1.9) {
        if (r.hud.prompt) c.use = true;
        else this.turn(c, p.yaw, this.turnTo(p.yaw, p.pos, crate.pos), dt);
      } else this.walk(r, c, crate.pos, dt);
      return;
    }

    // Walk and look inside things.
    if (r.time > this.leaveAt || cells(r.bag) > 17) this.goal = 'lift';
    this.wait -= dt;
    // People stop, look at what they found and look about.
    if (this.idle > 0) {
      this.idle -= dt;
      this.turn(c, p.yaw, Math.sin(this.idle * 1.7) * 1.2, dt);
      return;
    }
    if (this.goal === 'loot') {
      if (!this.aimBox || this.aimBox.empty || this.done.has(this.aimBox.id)) {
        if (this.aimBox) this.idle = 2 + Math.random() * 4;
        const boxes = r.boxes.filter((b) => !b.empty && !this.done.has(b.id));
        boxes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
        // Nobody knows where everything is.
        this.aimBox = boxes[Math.floor(Math.random() * Math.min(4, boxes.length))];
        if (this.aimBox) this.beside(r, this.aimBox.pos);
        return;
      }
      const b = this.aimBox;
      if (!b) {
        this.goal = 'lift';
        return;
      }
      if (b.pos.distanceTo(p.pos) < 1.9) {
        if (r.hud.prompt) c.use = true;
        this.wait = this.wait < -4 ? 0 : this.wait;
        if (this.wait < -3) this.done.add(b.id);
        return;
      }
      this.wait = 0;
      this.walk(r, c, this.front, dt);
    } else {
      // Makes up its mind once: between two that are equally far away it would walk to and fro.
      if (this.ride?.dead) this.ride = null;
      const l = (this.ride ??= r.lifts.filter((q) => !q.dead).sort((a, b) => a.center.distanceTo(p.pos) - b.center.distanceTo(p.pos))[0]);
      if (l.canCall()) {
        if (l.lever.distanceTo(p.pos) < 2) {
          if (r.hud.prompt) c.use = true;
          else this.turn(c, p.yaw, this.turnTo(p.yaw, p.pos, l.lever), dt);
          return;
        }
        this.walk(r, c, l.lever, dt);
      } else if (l.state === 'open' || l.state === 'closing') this.walk(r, c, l.car.position, dt);
      else if (l.center.distanceTo(p.pos) > 4) this.walk(r, c, l.center, dt);
      else this.turn(c, p.yaw, Math.sin(this.wobble) * 0.8, dt);
    }
    this.wobble += dt;
  }

  private turnTo(yaw: number, a: THREE.Vector3, b: THREE.Vector3): number {
    const want = Math.atan2(-(b.x - a.x), -(b.z - a.z));
    let d = (yaw - want) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private turn(c: Controls, _yaw: number, d: number, dt: number): void {
    c.lookX = THREE.MathUtils.clamp(d * 0.12, -3 * dt, 3 * dt);
    c.lookY = 0;
  }

  /** Moves in a world direction (a yaw in the player's convention), whatever way it looks. */
  private moveTo(c: Controls, yaw: number, way: number): void {
    c.moveX = Math.sin(yaw - way);
    c.moveY = Math.cos(yaw - way);
  }

  private hide(r: Raid, c: Controls, foe: Foe): void {
    const p = r.player;
    const q = r.nav.findCover(p.pos, foe.pos, 14, 5, []);
    if (!q) {
      c.moveY = -1;
      c.moveX = this.side;
      return;
    }
    const d = Math.atan2(-(q.x - p.pos.x), -(q.z - p.pos.z));
    if (q.distanceTo(p.pos) > 0.6) this.moveTo(c, p.yaw, d);
  }

  /** Where one can stand to look into a box: behind a counter the nearest free place may be on the wrong side of it. */
  private beside(r: Raid, box: THREE.Vector3): void {
    const way: THREE.Vector3[] = [];
    const q = new THREE.Vector3();
    let best = Infinity;
    this.front.copy(box);
    for (const far of [0.7, 1, 1.3, 1.6]) {
      for (let a = 0; a < 12; a++) {
        q.set(box.x + Math.cos(a * 0.5236) * far, box.y, box.z + Math.sin(a * 0.5236) * far);
        if (!r.solids.free(q.x, q.z, 0.36, q.y) || !r.nav.path(r.player.pos, q, 0.6, way)) continue;
        const d = way[way.length - 1].distanceTo(box);
        if (d >= best) continue;
        best = d;
        this.front.copy(q);
      }
      if (best < 1.7) return;
    }
  }

  private walk(r: Raid, c: Controls, goal: THREE.Vector3, dt: number): void {
    const p = r.player;
    // Stands under or over the next point: fell down, or was chased somewhere else on the way.
    const off = this.way[0] && Math.abs(this.way[0].y - p.pos.y) > 1.6 && Math.hypot(this.way[0].x - p.pos.x, this.way[0].z - p.pos.z) < 1.2;
    if (this.way.length === 0 || goal.distanceTo(this.to) > 1 || off) {
      this.to.copy(goal);
      this.way.length = 0;
      r.nav.path(p.pos, goal, 0.6, this.way);
      if (!this.way.length) this.way.push(goal.clone());
    }
    while (this.way.length > 1) {
      const near = Math.hypot(this.way[0].x - p.pos.x, this.way[0].z - p.pos.z);
      if (near > 1 || (near > 0.35 && !r.nav.reach(p.pos, this.way[1]))) break;
      this.way.shift();
    }
    const n = this.way[0];
    const want = Math.atan2(-(n.x - p.pos.x), -(n.z - p.pos.z));
    const d = this.turnTo(p.yaw, p.pos, n);
    this.turn(c, p.yaw, d, dt);
    c.lookY = (-0.06 - p.pitch) * 0.05;
    this.moveTo(c, p.yaw, want);
    c.sprint = Math.abs(d) < 0.4 && p.stamina > 30 && (this.goal === 'lift' || Math.sin(r.time * 0.5) > 0);
    if (p.pos.distanceTo(this.last) < 0.02) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt);
    this.last.copy(p.pos);
    if (this.stuck > 0.7) {
      this.stuck = 0;
      this.log.push(`stuck at ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)} going to ${n.x.toFixed(1)},${n.z.toFixed(1)}`);
      this.way.length = 0;
      c.roll = true;
    }
  }
}
