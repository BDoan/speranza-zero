import * as THREE from 'three';
import { Arena } from '../ai/arena';
import { rnd } from '../ai/foe';
import { MachineKind } from '../entities/robots';
import { findGear } from '../systems/armory';
import { LOOT_TEMPLATES, LootItem, LootRarity } from '../types/game';
import type { House } from './house';
import { Prop, PropKind } from './props';

let serial = 0;

export function makeItem(templateId: string): LootItem {
  const t = LOOT_TEMPLATES.find((x) => x.templateId === templateId) ?? LOOT_TEMPLATES[0];
  return { ...t, id: `raid_${Date.now().toString(36)}_${serial++}` };
}

/** What holds things. The last six are furniture that belongs to a house. */
export type BoxKind = 'case' | 'pod' | 'bag' | 'safe' | 'wardrobe' | 'fridge' | 'locker' | 'light_bulb' | 'microwave';

interface Table {
  odds: Record<LootRarity, number>;
  /** How often a thing is a piece of gear. */
  gear: number;
  /** At least so many things, and fewer than `least + more`. */
  least: number;
  more: number;
  /** Nothing but these. */
  only?: string[];
}

const TABLES: Record<BoxKind, Table> = {
  case: { odds: { common: 0.6, rare: 0.31, epic: 0.08, mythic: 0.01 }, gear: 0.09, least: 1, more: 2.2 },
  pod: { odds: { common: 0.05, rare: 0.45, epic: 0.4, mythic: 0.1 }, gear: 0.34, least: 4, more: 1 },
  bag: { odds: { common: 0.48, rare: 0.4, epic: 0.11, mythic: 0.01 }, gear: 0.06, least: 1, more: 2 },
  safe: {
    odds: { common: 0, rare: 0.4, epic: 0.46, mythic: 0.14 },
    gear: 0,
    least: 2,
    more: 2,
    only: ['silver_set', 'survey_map', 'copper_bar', 'gold_bar', 'gold_chronograph', 'gate_plans', 'line_drawings', 'orbital_blackbox']
  },
  wardrobe: { odds: { common: 0.56, rare: 0.34, epic: 0.1, mythic: 0 }, gear: 0.3, least: 1, more: 2, only: ['bathrobe', 'guest_soap', 'polymer_plates', 'silver_set', 'gold_chronograph'] },
  fridge: { odds: { common: 0.5, rare: 0.38, epic: 0.12, mythic: 0 }, gear: 0, least: 1, more: 3, only: ['seed_tin', 'field_dressing', 'antibiotics', 'champagne', 'lunch_box', 'isotope_vial'] },
  locker: {
    odds: { common: 0.5, rare: 0.38, epic: 0.12, mythic: 0 },
    gear: 0.34,
    least: 1,
    more: 2.4,
    only: ['cable_clamp', 'radio_valve', 'polymer_plates', 'suppressor_baffle', 'ion_battery', 'optic_prism', 'lunch_box', 'safety_memo', 'foreman_whistle', 'crew_photo']
  },
  light_bulb: { odds: { common: 0, rare: 0, epic: 0, mythic: 1 }, gear: 0, least: 1, more: 0, only: ['last_bulb'] },
  microwave: { odds: { common: 0, rare: 0, epic: 0, mythic: 1 }, gear: 0, least: 1, more: 0, only: ['microwave'] }
};

/** Things that lie in these houses and nowhere else, by the folder of the house. */
const AT_HOME: Record<string, string[]> = {
  hotel: ['guest_soap', 'room_key', 'bathrobe', 'hotel_bell', 'guest_book', 'champagne', 'gold_bar'],
  power: ['lunch_box', 'safety_memo', 'foreman_whistle', 'crew_photo', 'copper_bar', 'gold_bar', 'last_bulb'],
  cinema: ['popcorn', 'film_reel', 'perfume', 'odd_shoe'],
  town: ['popcorn', 'odd_shoe', 'mannequin_hand', 'fondue_fork', 'perfume', 'police_badge', 'film_reel', 'cuckoo_clock', 'tin_robot', 'station_watch', 'cow_bell', 'festival_cheese', 'train_ticket', 'rolling_trophy'],
  store: ['odd_shoe', 'mannequin_hand', 'perfume', 'fondue_fork', 'tin_robot', 'bathrobe', 'guest_soap', 'cuckoo_clock', 'microwave']
};
/** What is certain to lie in a box with this name, or how likely it is. */
const SURE: Record<string, [string, number]> = {
  'FILM CANS': ['film_reel', 1],
  'UNSOLD SWEETS': ['popcorn', 1],
  'LOST PROPERTY': ['odd_shoe', 0.8],
  'FIRST PRIZE': ['rolling_trophy', 1],
  'LOST LUGGAGE': ['station_watch', 0.4],
  'SLEEPER LUGGAGE': ['train_ticket', 0.7],
  'LEFT SHOES ONLY': ['odd_shoe', 1],
  'TOY CHEST': ['tin_robot', 0.8],
  'OLD CLOCKS': ['cuckoo_clock', 0.8],
  'SECRET RECIPE': ['fondue_fork', 0.8],
  'DRUM CASE': ['cow_bell', 0.8],
  'LOST AND FOUND': ['station_watch', 0.7],
  EVIDENCE: ['police_badge', 0.8],
  FRAGILE: ['festival_cheese', 0.6],
  SHOPPING: ['mannequin_hand', 0.5],
  "TOURIST'S CASE": ['perfume', 0.5],
  SNACKS: ['popcorn', 1],
  'ODD SHOES': ['odd_shoe', 1],
  TESTERS: ['perfume', 1],
  "HUSBAND'S SECRET": ['perfume', 0.6],
  'BATTERIES NOT INCLUDED': ['tin_robot', 1],
  'WEDDING LIST': ['fondue_fork', 1],
  'RETURNED GOODS': ['mannequin_hand', 0.8]
};
/** Machine hearts only come out of machines, the ledger never leaves the Concierge, the last bulb is in its socket, and some things there are only once: see SURE. */
const NOT_IN_BOXES = ['leaper_gyro_core', 'bastion_reactor', 'firefly_fuel_cell', 'warden_eye', 'ledger', 'last_bulb', 'microwave', 'rolling_trophy', 'train_ticket'];

function draw(kind: BoxKind, house: string): LootItem {
  const table = TABLES[kind];
  if (Math.random() < table.gear) return findGear();
  let r = Math.random();
  let rarity: LootRarity = 'common';
  for (const k of ['mythic', 'epic', 'rare', 'common'] as const) {
    if (!table.odds[k]) continue;
    rarity = k;
    r -= table.odds[k];
    if (r <= 0) break;
  }
  const lives = Object.values(AT_HOME).flat();
  const fits = (id: string): boolean => (table.only ? table.only.includes(id) : !NOT_IN_BOXES.includes(id)) && (!lives.includes(id) || !!AT_HOME[house]?.includes(id));
  const pool = LOOT_TEMPLATES.filter((t) => t.rarity === rarity && fits(t.templateId));
  return makeItem(pool[Math.floor(Math.random() * pool.length)].templateId);
}

/** Furniture of a house that can be searched. */
export interface Furniture {
  /** Where hands and eyes go: before its doors. */
  front: THREE.Vector3;
  open: () => void;
}

/** Something with things in it: a case, the pod's crate, a dead rival's pack, a wardrobe. */
export class LootBox {
  public readonly id = `box${serial++}`;
  public readonly pos = new THREE.Vector3();
  /** Where its sign hangs on the screen. */
  public readonly sign = new THREE.Vector3();
  public items: LootItem[] = [];
  /** Furniture has no body of its own. */
  private readonly prop: Prop | null = null;
  private done = false;
  private lid = 0;
  private twinkle = Math.random();
  private lit = false;

  constructor(
    public readonly kind: BoxKind,
    public readonly label: string,
    p: THREE.Vector3,
    yaw: number,
    private arena: Arena,
    rich: number,
    private readonly furniture: Furniture | null = null,
    house = ''
  ) {
    this.pos.copy(p);
    if (furniture) this.sign.copy(furniture.front);
    else {
      this.sign.copy(p).setY(p.y + (kind === 'bag' ? 0.3 : 0.55));
      this.prop = new Prop(kind === 'pod' ? 'crate' : (kind as PropKind));
      this.prop.root.position.copy(p);
      this.prop.root.rotation.y = yaw;
      arena.scene.add(this.prop.root);
    }
    const { least, more } = TABLES[kind];
    const n = least + (more && Math.floor(Math.random() * more) + Math.floor(Math.max(0, rich - 1) + Math.random()));
    for (let i = 0; i < n; i++) this.items.push(draw(kind, house));
    const [own, chance] = SURE[label] ?? ['', 0];
    if (Math.random() < chance && LOOT_TEMPLATES.some((t) => t.templateId === own)) this.items.push(makeItem(own));
  }

  public get opened(): boolean {
    return this.done;
  }

  public set opened(on: boolean) {
    if (on && !this.done) this.furniture?.open();
    this.done = on;
  }

  public get empty(): boolean {
    return this.opened && this.items.length === 0;
  }

  /** Lies on something that goes up or down. */
  public rise(by: number): void {
    this.pos.y += by;
    this.sign.y += by;
    if (this.prop) this.prop.root.position.y += by;
  }

  /** Lies in something that drives along x. */
  public slide(by: number): void {
    this.pos.x += by;
    this.sign.x += by;
    if (this.prop) this.prop.root.position.x += by;
    this.lit = false;
  }

  /** Somebody was here first. */
  public loot(): void {
    this.items = [];
    this.opened = true;
  }

  public update(dt: number, eye: THREE.Vector3): void {
    const d = this.pos.distanceTo(eye);
    const { prop } = this;
    if (prop) {
      prop.root.visible = d < 95;
      if (!this.lit) {
        this.lit = true;
        this.arena.light(this.pos, prop.light);
      }
      if (this.opened && this.lid < 1) {
        this.lid = Math.min(1, this.lid + dt * 1.9);
        const k = this.lid * this.lid * (3 - 2 * this.lid);
        const part = prop.parts.get('lid');
        if (part) part.rotation.x = -1.85 * k;
      }
    }
    // Shut ones glitter now and then. Not through ceilings.
    if (!this.opened && d < 30 && Math.abs(this.pos.y - eye.y) < 2.8) {
      this.twinkle -= dt;
      if (this.twinkle <= 0) {
        this.twinkle = 1.5;
        v.copy(this.furniture ? this.sign : this.pos);
        if (!this.furniture) v.y += this.kind === 'bag' ? 0.42 : 0.72;
        this.arena.fx.star(v, 0.5, this.kind === 'pod' || this.kind === 'safe' ? '#ffb45a' : '#ffe2a8', 0.42);
      }
    }
  }

  public dispose(): void {
    this.prop?.dispose();
  }
}

const NAMES: Partial<Record<BoxKind, string>> = { safe: 'SAFE', wardrobe: 'WARDROBE', fridge: 'FRIDGE', locker: 'LOCKERS', light_bulb: 'THE LAST BULB', microwave: 'THE MICROWAVE' };
/** What the loose cases of a house are. */
const CASES: Record<string, string[]> = {
  hotel: ['SUITCASE', 'HAT BOX', 'TRAVEL CASE', "PORTER'S CASE"],
  power: ['TOOL BOX', 'SPARE PARTS', 'FIRST AID BOX', "PLUMBER'S CASE"],
  cinema: ['LOST UMBRELLAS', 'COATS', 'HANDBAG', 'BOX OFFICE'],
  store: ['PARCEL', 'SHOPPING BAG', 'SPECIAL OFFER', 'GIFT WRAPPED'],
  town: ['LOST LUGGAGE', 'PICNIC BASKET', "TOURIST'S CASE", 'SHOPPING']
};
/** The harder it is to get to a floor, the more is left there: in the hotel from the lobby to the roof garden, in the dam from the cellar to the gallery. */
const RICHER: Record<string, number[]> = { hotel: [1, 1.1, 1.3, 1.4, 1.6, 2, 2.2], power: [1.5, 1.15, 1.3], cinema: [1.2, 1.3, 1.5], store: [1.15, 1.15, 1.25, 1.25, 1.4], town: [1.1] };

/** Everything in a house that can be searched. Somebody has been at some of it before. */
export function searchable(house: House, arena: Arena, rich: number): LootBox[] {
  house.shut();
  return house.data.cases.map(([x, y, z, turn, kind, name], i) => {
    const k = kind as BoxKind;
    const loose = k === 'case';
    const label = loose && name ? String(name) : (NAMES[k] ?? CASES[house.name][i % 4]);
    const furniture = loose ? null : { front: house.front(i), open: () => house.open(i) };
    const box = new LootBox(k, label, v.set(x, y, z), turn, arena, rich * RICHER[house.name][house.floor(y)], furniture, house.name);
    if (k !== 'safe' && k !== 'light_bulb' && SURE[label]?.[1] !== 1 && Math.random() < 0.22) box.loot();
    return box;
  });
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
        const y = S.height(b.p.x, b.p.z, b.p.y) + 0.24;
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
