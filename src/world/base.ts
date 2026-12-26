import * as THREE from 'three';
import { detailReady, rough, shade } from '../engine/detail';
import { House } from './house';
import { Solids } from './solids';
import { seeThrough, SurfaceStack } from './surfaces';

/** What can be extended in it: tools/art/base.py (`furnish`). */
export type Part = 'kennel' | 'bench' | 'stash' | 'med' | 'kitchen' | 'radio';

/** Turns a minute of the great wheel. */
const WHEEL = 3;

/**
 * The top station of the old cableway, 68 metres above the floor of the valley: the player's base of operations. It has
 * its own ground and walls, because nobody ever walks from it into the valley.
 */
export class Base {
  public readonly group = new THREE.Group();
  public readonly solids: Solids;
  public readonly floor: number;
  /** How far each part of it has been built. */
  private steps = new Map<Part, number>();

  private constructor(public readonly house: House) {
    const alone = house.data.alone!;
    this.floor = alone.floor;
    this.solids = new Solids(new Float32Array((alone.area[2] + 1) * (alone.area[3] + 1)).fill(alone.floor), alone);
    this.group.name = 'base';
    this.group.visible = false;
    this.group.add(house.group);
  }

  public static async load(stack: SurfaceStack, aniso: number): Promise<Base> {
    const [house] = await Promise.all([House.load('base'), detailReady]);
    const b = new Base(await house.build(stack, aniso));
    for (const m of house.group.children as THREE.Mesh[]) if (m.name.startsWith('solid')) b.group.add(shade(rough([m.geometry], 1, 0.02, m.matrix, seeThrough)));
    for (const part of Object.keys(house.data.stages!) as Part[]) b.build(part, 0);
    return b;
  }

  /** A place with a name. */
  public spot(name: string, out = new THREE.Vector3()): THREE.Vector3 {
    const [x, y, z] = this.house.data.spots![name];
    return out.set(x, y, z);
  }

  /** Which way somebody at this place looks: 0 = south, a quarter turn = east. */
  public turn(name: string): number {
    return this.house.data.spots![name][3];
  }

  /** Puts up what belongs to this step of a part. */
  public build(part: Part, step: number): void {
    if (this.steps.get(part) === step) return;
    this.steps.set(part, step);
    const { alone, stages } = this.house.data;
    this.house.furnishAs(part, step);
    for (const [, from, to, first, end] of stages![part]) for (let i = first; i < end; i++) this.solids.setBox(i, step >= from && step <= to ? (alone!.boxes[i][8] ?? 3) : 0);
  }

  public update(dt: number, camera: THREE.Camera): void {
    const wheel = this.house.loose.get('wheel');
    if (wheel) wheel.rotation.y += (dt * WHEEL * Math.PI * 2) / 60;
    this.house.update(camera);
  }
}
