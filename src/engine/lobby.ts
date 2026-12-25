import * as THREE from 'three';
import { outfitFor, Outfit, Person } from '../entities/people';
import { Gun, GunRack } from '../entities/guns';
import { LifterLoadout, TraderId, WeatherCondition } from '../types/game';
import { newEntityLight } from '../world/materials';
import { Prop } from '../world/props';
import { Valley } from '../world/valley';
import { Stage } from './stage';

export type LobbyView = 'person' | 'gun' | 'wide';

/** The part of the screen that no plate covers, in CSS pixels. */
export interface FreeArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

const STAND = new THREE.Vector3(-0.6, 0, 56.5);
const CASE = new THREE.Vector3(0.82, 0, 56.0);

const FOLK: Record<TraderId, Outfit> = {
  shani: { pieces: ['body', 'goggles', 'scarf', 'hood'], worn: { vest: 'harness' }, jacket: '#b5563c', pack: '#6d7a68', head: '#e6d3ad' },
  vittore: { pieces: ['body', 'mask', 'goggles', 'scarf'], worn: { helmet: 'helmet', vest: 'pads' }, jacket: '#6c7466', pack: '#a8763e', head: '#8d9a8c' },
  dottore: { pieces: ['body', 'mask', 'scarf', 'hood'], worn: { vest: 'harness' }, jacket: '#d9d6c8', pack: '#4f8f86', head: '#cfe0dc' }
};

const v0 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

/** Home on the screen: the lifter with the valley behind, and the gun on its case. */
export class Lobby {
  private group = new THREE.Group();
  private person: Person;
  private box = new Prop('case');
  private gun: Gun | null = null;
  private gunLight = newEntityLight();
  /** The middle of the gun, seen from its grip, and its length. */
  private gunMid = new THREE.Vector3();
  private gunLong = 1;
  private view: LobbyView = 'person';
  private pos = new THREE.Vector3();
  private rot = new THREE.Quaternion();
  private fov = 36;
  private shift = new THREE.Vector2();
  private fresh = true;
  private turn = 0;
  private spin = 0;
  private spinSpeed = 0;
  private drop = 0;
  private time = 0;
  private worn = '';
  private kit: LifterLoadout | null = null;
  private ground: number;

  constructor(
    private valley: Valley,
    private rack: GunRack,
    private root: THREE.Scene,
    private stage: Stage
  ) {
    this.ground = valley.solids.height(STAND.x, STAND.z);
    this.person = new Person(outfitFor(2), true);
    this.person.root.position.set(STAND.x, this.ground, STAND.z);
    valley.lightAt(STAND, this.person.light.uAmb.value);
    this.box.root.position.set(CASE.x, valley.solids.height(CASE.x, CASE.z), CASE.z);
    this.box.root.rotation.y = 0.18;
    valley.lightAt(CASE, this.box.light.uAmb.value);
    this.gunLight.uAmb.value.copy(this.box.light.uAmb.value);
    this.group.add(this.person.root, this.box.root);
    root.add(this.group);
  }

  /** Shows this kit on the figure and its gun on the case. A gun that is not loaded yet comes a moment later. */
  public dress(l: LifterLoadout): void {
    this.kit = l;
    const gun = l.weapon.platform;
    if (this.rack.has(gun)) this.put(l);
    else void this.rack.need([gun]).then(() => this.kit === l && l.weapon.platform === gun && this.put(l));
  }

  private put(l: LifterLoadout): void {
    const key = JSON.stringify([l.weapon, l.armorClass]);
    if (key === this.worn) return;
    const gunKey = JSON.stringify(l.weapon);
    if (this.worn && !this.worn.startsWith(`[${gunKey}`)) this.drop = 1;
    this.worn = key;
    this.person.wear(outfitFor(l.armorClass));
    this.person.hold(this.rack.assemble(l.weapon, this.person.light));
    this.gun?.group.removeFromParent();
    this.gun = this.rack.assemble(l.weapon, this.gunLight);
    const size = new THREE.Box3().setFromObject(this.gun.group);
    size.getCenter(this.gunMid).setX(0);
    this.gunLong = size.max.z - size.min.z;
    this.group.add(this.gun.group);
  }

  public show(view: LobbyView): void {
    this.view = view;
  }

  public enter(w: WeatherCondition): void {
    this.group.visible = true;
    this.fresh = true;
    this.weather(w);
  }

  public weather(w: WeatherCondition): void {
    this.valley.setWeather(w, this.root);
  }

  public leave(camera: THREE.PerspectiveCamera): void {
    this.group.visible = false;
    camera.clearViewOffset();
  }

  /** The player turns the figure or the gun with a finger. */
  public drag(dx: number): void {
    this.spin += dx * 0.011;
    this.spinSpeed = dx * 0.4;
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, free: FreeArea): void {
    this.time += dt;
    this.spin += this.spinSpeed * dt;
    this.spinSpeed *= Math.exp(-4 * dt);
    if (this.view !== 'gun') this.turn += (this.spin - this.turn) * (1 - Math.exp(-14 * dt));
    const p = this.person;
    p.root.rotation.y = 0.28 + this.turn;
    p.update(dt);
    if (this.gun) {
      this.drop = Math.max(0, this.drop - dt * 3.4);
      const k = this.drop * this.drop;
      const g = this.gun.group;
      g.rotation.set(0, 4.5 + (this.view === 'gun' ? this.spin * 0.35 : 0), Math.PI / 2 - k * 0.5, 'YXZ');
      v0.copy(this.gunMid).applyEuler(g.rotation);
      g.position.set(CASE.x - v0.x, this.box.root.position.y + 0.655 + k * 0.5, CASE.z - v0.z);
    }
    // Where the camera wants to be.
    const W = window.innerWidth;
    const H = window.innerHeight;
    const g = this.ground;
    const sway = Math.sin(this.time * 0.31) * 0.05;
    let fov = 36;
    if (this.view === 'gun') {
      this.pos.set(CASE.x - 0.02 + sway * 0.4, g + 1.72, CASE.z + 0.78);
      v0.set(CASE.x, g + 0.62, CASE.z);
      // The case, or a longer gun, fills the width of the free area.
      const wide = Math.max(1.2, this.gunLong * 1.18);
      const d = this.pos.distanceTo(v0);
      fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max((wide * H) / free.w, (0.8 * H) / free.h) / 2 / d));
    } else {
      const far = this.view === 'wide' ? 1.25 : 1;
      this.pos.set(STAND.x + (1.02 + sway) * far, g + 1.38, STAND.z + 3.5 * far);
      v0.set(STAND.x + 0.05, g + 1.02, STAND.z);
      const d = this.pos.distanceTo(v0);
      // Head to boots, with some air.
      fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max((2.24 * H) / free.h, (1.25 * H) / free.w) / 2 / d));
    }
    fov = Math.min(78, fov);
    q0.setFromRotationMatrix(m0.lookAt(this.pos, v0, THREE.Object3D.DEFAULT_UP));
    const sx = W / 2 - (free.x + free.w / 2);
    const sy = H / 2 - (free.y + free.h / 2);
    const k = this.fresh ? 1 : 1 - Math.exp(-5.5 * dt);
    this.fresh = false;
    camera.position.lerp(this.pos, k);
    this.rot.copy(camera.quaternion).slerp(q0, k);
    camera.quaternion.copy(this.rot);
    this.fov += (fov - this.fov) * k;
    this.shift.x += (sx - this.shift.x) * k;
    this.shift.y += (sy - this.shift.y) * k;
    camera.fov = this.fov;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, this.shift.x, this.shift.y, W, H);
    camera.updateMatrixWorld();
    this.valley.update(dt, p.root.position, camera, 0.12);
  }

  /** Jumps to the wanted place at once, as when the screen is folded. */
  public settle(): void {
    this.fresh = true;
  }

  /** Small pictures of the people in town, taken with the game's own camera. */
  public portraits(size = 200): Record<TraderId, string> {
    const cam = new THREE.PerspectiveCamera(17, window.innerWidth / window.innerHeight, 0.05, 900);
    const out = {} as Record<TraderId, string>;
    this.group.visible = false;
    const fog = this.root.fog;
    const g = document.createElement('canvas');
    g.width = g.height = size;
    const ctx = g.getContext('2d')!;
    const src = this.stage.renderer.domElement;
    let i = 0;
    for (const [id, outfit] of Object.entries(FOLK) as [TraderId, Outfit][]) {
      const who = new Person(outfit, true);
      const at = v0.set(STAND.x + i * 0.4, this.ground, STAND.z).clone();
      who.root.position.copy(at);
      who.root.rotation.y = 0.45 - i * 0.32;
      this.valley.lightAt(at, who.light.uAmb.value);
      this.root.add(who.root);
      for (let n = 0; n < 12; n++) who.update(1 / 20);
      who.root.updateMatrixWorld(true);
      cam.position.set(at.x + 0.35, this.ground + 1.62, at.z + 2.6);
      cam.lookAt(at.x, this.ground + 1.5, at.z);
      cam.updateMatrixWorld();
      this.valley.update(0, at, cam, 0);
      this.stage.render(this.root, cam, 1);
      this.valley.afterRender();
      const s = Math.min(src.width, src.height) * 0.86;
      ctx.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, size, size);
      out[id] = g.toDataURL('image/jpeg', 0.86);
      who.dispose();
      i++;
    }
    this.root.fog = fog;
    this.group.visible = true;
    return out;
  }
}
