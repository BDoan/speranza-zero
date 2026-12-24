import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { rnd } from '../ai/foe';
import { MachineKind } from '../entities/robots';
import { findGear } from '../systems/armory';
import { LOOT_TEMPLATES, LootItem, LootRarity } from '../types/game';
import { Prop, PropKind } from './props';

let serial = 0;

export function makeItem(templateId: string): LootItem {
  const t = LOOT_TEMPLATES.find((x) => x.templateId === templateId) ?? LOOT_TEMPLATES[0];
  return { ...t, id: `raid_${Date.now().toString(36)}_${serial++}` };
}

const CHANCE: Record<'case' | 'pod' | 'bag', Record<LootRarity, number>> = {
  case: { common: 0.54, rare: 0.32, epic: 0.12, mythic: 0.02 },
  pod: { common: 0.05, rare: 0.4, epic: 0.4, mythic: 0.15 },
  bag: { common: 0.44, rare: 0.4, epic: 0.14, mythic: 0.02 }
};
/** How often a thing is a piece of gear. */
const GEAR = { case: 0.09, pod: 0.34, bag: 0.06 } as const;

/** Machine hearts only come out of machines. */
const NOT_IN_BOXES = ['leaper_gyro_core', 'bastion_reactor', 'firefly_fuel_cell', 'warden_eye'];

function draw(kind: 'case' | 'pod' | 'bag'): LootItem {
  if (Math.random() < GEAR[kind]) return findGear();
  let r = Math.random();
  let rarity: LootRarity = 'common';
  for (const k of ['mythic', 'epic', 'rare', 'common'] as const) {
    r -= CHANCE[kind][k];
    if (r <= 0) {
      rarity = k;
      break;
    }
  }
  const pool = LOOT_TEMPLATES.filter((t) => t.rarity === rarity && !NOT_IN_BOXES.includes(t.templateId));
  return makeItem(pool[Math.floor(Math.random() * pool.length)].templateId);
}

/** Something with things in it: a case, the pod's crate, a dead rival's pack. */
export class LootBox {
  public readonly id = `box${serial++}`;
  public readonly pos = new THREE.Vector3();
  public items: LootItem[] = [];
  public opened = false;
  public readonly prop: Prop;
  private lid = 0;
  private twinkle = Math.random();
  private lit = false;

  constructor(
    public readonly kind: 'case' | 'pod' | 'bag',
    public readonly label: string,
    p: THREE.Vector3,
    yaw: number,
    private arena: Arena,
    rich: number
  ) {
    const model: PropKind = kind === 'pod' ? 'crate' : kind;
    this.prop = new Prop(model);
    this.pos.copy(p);
    this.prop.root.position.copy(p);
    this.prop.root.rotation.y = yaw;
    arena.scene.add(this.prop.root);
    const n = kind === 'pod' ? 4 : kind === 'bag' ? 1 + Math.round(Math.random()) : 1 + Math.floor(Math.random() * 2.5);
    for (let i = 0; i < n + (Math.random() < rich - 1 ? 1 : 0); i++) this.items.push(draw(kind));
  }

  public get empty(): boolean {
    return this.opened && this.items.length === 0;
  }

  public update(dt: number, eye: THREE.Vector3): void {
    const d = this.pos.distanceTo(eye);
    this.prop.root.visible = d < 95;
    if (!this.lit) {
      this.lit = true;
      this.arena.light(this.pos.x, this.pos.z, this.prop.light.uAmb.value);
    }
    if (this.opened && this.lid < 1) {
      this.lid = Math.min(1, this.lid + dt * 1.9);
      const k = this.lid * this.lid * (3 - 2 * this.lid);
      const part = this.prop.parts.get('lid');
      if (part) part.rotation.x = -1.85 * k;
    }
    if (!this.opened && d < 30) {
      this.twinkle -= dt;
      if (this.twinkle <= 0) {
        this.twinkle = 1.5;
        const y = this.kind === 'bag' ? 0.42 : 0.72;
        this.arena.fx.star(v.copy(this.pos).setY(this.pos.y + y), 0.5, this.kind === 'pod' ? '#ffb45a' : '#ffe2a8', 0.42);
      }
    }
  }

  public dispose(): void {
    this.prop.dispose();
  }
}

const v = new THREE.Vector3();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const s = new THREE.Vector3();

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  kind: string;
  rest: boolean;
}

/** Glowing scrap from broken machines. It flies to the player who walks near. */
export class Scrap {
  private bits: Bit[] = [];
  private mesh: THREE.InstancedMesh;
  /** Called for every piece picked up. */
  public onTake: ((kind: string, p: THREE.Vector3) => void) | null = null;

  constructor(private arena: Arena) {
    const g = new THREE.OctahedronGeometry(0.085, 0).scale(1, 1.5, 1);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color('#5fe0ff').multiplyScalar(2.6) }), 48);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    arena.scene.add(this.mesh);
  }

  public drop(p: THREE.Vector3, n: number, kind: string): void {
    for (let i = 0; i < n && this.bits.length < 48; i++) {
      this.bits.push({ p: p.clone(), v: new THREE.Vector3(rnd(-2.4, 2.4), rnd(2.5, 5), rnd(-2.4, 2.4)), t: rnd(0, 6), kind, rest: false });
    }
  }

  public update(dt: number, to: THREE.Vector3, alive: boolean): void {
    const S = this.arena.solids;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      b.t += dt;
      v.set(to.x - b.p.x, to.y + 0.9 - b.p.y, to.z - b.p.z);
      const d = v.length();
      if (alive && d < 0.75) {
        this.bits.splice(i, 1);
        this.onTake?.(b.kind, b.p);
        continue;
      }
      if (alive && d < 4.2 && b.rest) {
        b.v.copy(v).multiplyScalar((9 + 12 * (1 - d / 4.2)) / d);
        b.p.addScaledVector(b.v, dt);
      } else if (!b.rest) {
        b.v.y -= 13 * dt;
        b.p.addScaledVector(b.v, dt);
        S.push(b.p, 0.1, 0.2, 0.1);
        const y = S.height(b.p.x, b.p.z) + 0.24;
        if (b.p.y < y) {
          b.p.y = y;
          b.v.multiplyScalar(0.45);
          b.v.y = Math.abs(b.v.y);
          if (b.v.y < 0.8) b.rest = true;
        }
      }
    }
    this.bits.forEach((b, i) => {
      e.set(0, b.t * 2.4, 0.2);
      m.compose(v.copy(b.p).setY(b.p.y + (b.rest ? Math.sin(b.t * 2.6) * 0.05 + 0.1 : 0)), q.setFromEuler(e), s.setScalar(1));
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.count = this.bits.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** What a machine leaves besides scrap. */
export function heartOf(kind: MachineKind): LootItem | null {
  if (kind === 'mauler') return makeItem('leaper_gyro_core');
  if (kind === 'bulwark') return makeItem('bastion_reactor');
  if (kind === 'cinder' && Math.random() < 0.6) return makeItem('firefly_fuel_cell');
  if ((kind === 'shrike' || kind === 'wrecker') && Math.random() < 0.4) return makeItem((['arc_alloy_cell', 'servo_pair', 'ion_battery', 'warden_eye'] as const)[Math.floor(Math.random() * 4)]);
  return null;
}
