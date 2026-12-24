// Runs a raid without the menus: npx vite, then /dev/raid.html. Time only moves when test.run() is called.
import * as THREE from 'three';
import { Nav } from '../src/ai/nav';
import { Rival } from '../src/ai/rival';
import { Sound } from '../src/audio/sound';
import { options, T } from '../src/config/tuning';
import { Controls, noControls } from '../src/engine/player';
import { Raid, RaidSetup } from '../src/engine/raid';
import { Stage } from '../src/engine/stage';
import { GunRack } from '../src/entities/guns';
import { loadPeople } from '../src/entities/people';
import { loadMachines } from '../src/entities/robots';
import { createDefaultProfile, RaidResultSummary } from '../src/types/game';
import { loadProps } from '../src/world/props';
import { Valley } from '../src/world/valley';
import { AVERAGE, Bot } from './bot';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.08, 2600);
const stage = new Stage(document.body);
stage.exposure = 1.55;
const errors: string[] = [];
const log = console.error;
console.error = (...a) => {
  errors.push(a.map(String).join(' ').slice(0, 1500));
  log(...a);
};
const sound = new Sound();
let valley: Valley;
let nav: Nav;
let rack: GunRack;

const test = {
  THREE, scene, camera, stage, errors, T, options, Rival, Bot, AVERAGE,
  bot: null as Bot | null,
  raid: null as Raid | null,
  feed: [] as string[],
  result: null as RaidResultSummary | null,
  controls: noControls() as Controls,
  /** Decides what the thumbs do; called before every step. */
  brain: null as ((raid: Raid, c: Controls, dt: number) => void) | null,
  opened: null as unknown,
  async load() {
    const t0 = performance.now();
    await Promise.all([Valley.load(stage.renderer).then((v) => (valley = v)), loadPeople(), GunRack.load().then((r) => (rack = r)), loadMachines(), loadProps()]);
    scene.add(valley.group);
    scene.environment = valley.environment;
    const t1 = performance.now();
    nav = new Nav(valley.solids);
    return { load: Math.round(t1 - t0), nav: Math.round(performance.now() - t1) };
  },
  start(set: Partial<RaidSetup> = {}) {
    test.raid?.dispose();
    test.feed.length = 0;
    test.result = null;
    const p = createDefaultProfile();
    test.raid = new Raid(valley, nav, rack, sound, stage, scene, { loadout: p.loadout, pouch: [], weather: 'clear', mode: 'pvpve', rank: 2, free: false, ...set }, {
      onOpen: (b) => {
        test.opened = b;
        for (const i of [...b.items]) test.raid!.take(b.id, i.id);
      },
      onFeed: (t) => test.feed.push(`${test.raid ? test.raid.time.toFixed(0) : 0}s ${t}`),
      onHit: () => {},
      onFinished: (s) => (test.result = s)
    });
  },
  /** Seconds of play without drawing. */
  run(seconds: number, step = 1 / 60) {
    const r = test.raid!;
    let worst = 0;
    const t0 = performance.now();
    let n = 0;
    for (let t = 0; t < seconds && !r.over; t += step) {
      const c = test.controls;
      if (test.brain) test.brain(r, c, step);
      else test.bot?.think(r, c, step);
      const a = performance.now();
      camera.aspect = innerWidth / innerHeight;
      r.update(step, c, camera);
      // Drawing would do this; without it machines stay where they were built.
      scene.updateMatrixWorld();
      worst = Math.max(worst, performance.now() - a);
      c.roll = c.reload = c.heal = c.use = c.talk = c.crouch = false;
      c.lookX = c.lookY = 0;
      n++;
    }
    return { frames: n, average: +((performance.now() - t0) / Math.max(1, n)).toFixed(2), worst: +worst.toFixed(1) };
  },
  draw() {
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld();
    stage.render(scene, camera, test.raid?.time ?? 0);
    valley.afterRender();
    const i = stage.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles };
  },
  valley: () => valley,
  /** Sends a body along random ways and tells where it gets caught. */
  walk(n: number, wide = 0.6, body = 0.36) {
    const spots: Record<string, number> = {};
    let caught = 0;
    let none = 0;
    const s = valley.solids;
    const L = s.limit;
    const way: THREE.Vector3[] = [];
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const a = nav.somewhere(new THREE.Vector3(rand(L.minX, L.maxX), 0, rand(L.minZ, L.maxZ)), 0, 6, wide);
      const b = nav.somewhere(new THREE.Vector3(rand(L.minX, L.maxX), 0, rand(L.minZ, L.maxZ)), 0, 6, wide);
      if (!nav.path(a, b, wide, way)) {
        none++;
        const k = `NO WAY ${Math.round(b.x / 4) * 4},${Math.round(b.z / 4) * 4}`;
        spots[k] = (spots[k] ?? 0) + 1;
        continue;
      }
      const p = a.clone();
      p.y = s.height(p.x, p.z);
      let still = 0;
      const last = p.clone();
      for (let step = 0; way.length && step < 6000; step++) {
        const q = way[0];
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < 0.5) {
          way.shift();
          continue;
        }
        p.x += ((q.x - p.x) / d) * Math.min(d, 0.12);
        p.z += ((q.z - p.z) / d) * Math.min(d, 0.12);
        s.push(p, body, 1.75);
        const h = s.height(p.x, p.z);
        p.y += (h - p.y) * 0.4;
        if (step % 20 === 19) {
          if (p.distanceTo(last) < 0.3) still++;
          else still = 0;
          last.copy(p);
          if (still > 2) {
            const k = `${p.x.toFixed(0)},${p.z.toFixed(0)}>${q.x.toFixed(1)},${q.z.toFixed(1)}`;
            spots[k] = (spots[k] ?? 0) + 1;
            caught++;
            break;
          }
        }
      }
    }
    return { n, caught, none, ms: Math.round(performance.now() - t0), spots: Object.entries(spots).sort((x, y) => y[1] - x[1]).slice(0, 25) };
  }
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);
(window as unknown as { test: typeof test }).test = test;
