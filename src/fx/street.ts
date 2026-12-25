import * as THREE from 'three';
import type { Effects } from './effects';
import type { Piece } from './furniture';
import type { Host } from './ruins';
import { Body, Wreck, Wrecks } from './wrecks';

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const UP = new THREE.Vector3(0, 1, 0);
const a0 = new THREE.Vector3();
const a1 = new THREE.Vector3();
/** A lamp post breaks this high above its foot (metres), and is so long from there. */
const STUMP = 0.36;
const LONG = 6.7;
/** Where one looks along it whether it lies on something already. */
const ALONG = [1.6, 3, 4.4, 5.6, LONG];

/** Lamp posts that come down on somebody, and solar panels that keep their sunshine for a rainy day. */
export class Street {
  constructor(private fx: Effects, private host: Host, private wrecks: Wrecks) {}

  /** It creaks, it leans, and then there is no holding it. It falls the way it was pushed, on whatever is there. */
  public fell(p: Piece, w: Wreck, way: THREE.Vector3, mine: boolean): void {
    const b = w.rest;
    const to = new THREE.Vector3(way.x, 0, way.z);
    if (to.lengthSq() < 1e-3) to.set(rnd(-1, 1), 0, rnd(-1, 1));
    to.normalize();
    const axis = new THREE.Vector3().crossVectors(UP, to);
    const foot = p.at.clone().setY(p.at.y + STUMP);
    const arm = b.home.clone().sub(foot);
    const at = (lean: number, s: number, out: THREE.Vector3): THREE.Vector3 => out.copy(foot).addScaledVector(to, s * Math.sin(lean)).setY(foot.y + s * Math.cos(lean));
    let lean = 0;
    let fast = 0.12;
    let hops = 0;
    this.host.say('post-creaks', foot, 1, rnd(0.95, 1.05), 0.2);
    this.fx.sparks(foot, UP, Math.ceil(22 * this.fx.share(foot)), 2, 9, 1.2, '#ffc27a', 9, 0.024, 0.8);
    this.buzz(foot, 7);
    // Where its light will be.
    const spot = at(1.5, LONG - 0.6, new THREE.Vector3());
    this.fx.warn(spot.setY(this.fx.floor(spot)), 1.7, 1.7, '#ffcf6a');
    this.wrecks.plan(b, (_, dt) => {
      fast += ((1.5 * 14) / LONG) * Math.sin(lean + 0.035) * dt;
      lean += fast * dt;
      let lies = lean > 1.62;
      if (!lies && lean > 0.9) lies = ALONG.some((s) => at(lean, s, a0).y < this.fx.floor(a1.copy(a0).setY(a0.y + 0.4)) + 0.08);
      if (lies && fast > 0) {
        if (!hops++) this.lands(p, b, (s) => at(lean, s, new THREE.Vector3()), mine);
        lean -= fast * dt;
        fast *= -0.16;
      }
      b.q.setFromAxisAngle(axis, lean);
      b.p.copy(arm).applyQuaternion(b.q).add(foot);
      return hops < 3;
    }, true, true);
  }

  private lands(p: Piece, b: Body, at: (s: number) => THREE.Vector3, mine: boolean): void {
    const { fx } = this;
    const end = at(LONG);
    this.host.say('post-falls', at(LONG * 0.6), 1, rnd(0.95, 1.05), 0.2);
    fx.shake += 0.45 * Math.max(0, 1 - fx.eye.distanceTo(end) / 16);
    for (let s = 1; s < LONG; s += 1.1) fx.dust(at(s).setY(fx.floor(at(s)) + 0.04), 0.8, 3);
    // The lamp at its end bursts.
    fx.blink(end, '#ffe6b8', 10, 0.3);
    fx.sparks(end, UP, Math.ceil(30 * fx.share(end)), 3, 10, 1.2, '#ffd890', 10, 0.024, 0.8);
    for (let i = 0; i < 14 * fx.share(end); i++) this.host.stuff.toss('shard', end, a1.set(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), { color: '#fff4dc', size: rnd(1, 1.7) });
    for (const s of [2.4, 4.3, 6.2]) this.host.hurt(at(s), 1.5, 150, mine, true, 'Saw the light');
    this.host.broke(p);
    b.w.set(0, 0, 0);
  }

  /** Loose ends of a cable. They have not been switched off. */
  private buzz(at: THREE.Vector3, seconds: number): void {
    for (let t = 0.1; t < seconds; t += rnd(0.15, 0.7)) {
      this.fx.soon(t, () => {
        const to = a0.set(at.x + rnd(-0.7, 0.7), at.y - STUMP + 0.05, at.z + rnd(-0.7, 0.7)).clone();
        this.fx.arc(at, to, '#9fd8ff', 0.07, 0.14);
        if (Math.random() < 0.4) this.host.say('zap', at, 0.3, rnd(1, 1.4), 0.2);
      });
    }
  }

  /** All the sunshine it has saved up comes out at once. */
  public short(p: Piece, mine: boolean): void {
    const { fx } = this;
    const c = p.mid.clone();
    this.host.say('short-circuit', c, 1, rnd(0.95, 1.05), 0.2);
    fx.blink(c, '#9fd8ff', 22, 1);
    for (let i = 0; i < 11; i++) {
      fx.soon(i * 0.085, () => {
        const a = rnd(0, 6.283);
        const far = rnd(1.4, 3.6);
        const to = a0.set(c.x + Math.cos(a) * far, 0, c.z + Math.sin(a) * far).setY(c.y + 1).clone();
        to.y = fx.floor(to) + 0.04;
        const from = a1.set(rnd(p.min.x, p.max.x), p.max.y * 0.8, rnd(p.min.z, p.max.z)).applyQuaternion(p.turn).add(p.at).clone();
        fx.arc(from, to, i % 3 ? '#9fd8ff' : '#fff3c0', rnd(0.14, 0.26), 0.2);
        fx.sparks(to, UP, Math.ceil(8 * fx.share(to)), 2, 8, 1.2, '#a8e4ff', 10, 0.02, 0.6);
      });
    }
    for (const t of [0.05, 0.5]) fx.soon(t, () => this.host.hurt(c, 3.8, 55, mine, true, 'Renewable energy'));
  }
}
