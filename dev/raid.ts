// Runs a raid without the menus: npx vite, then /dev/raid.html. Time only moves when test.run() is called.
import '../src/ui/style.css';
import '../src/ui/raid.css';
import '../src/ui/pc.css';
import * as THREE from 'three';
import { Nav } from '../src/ai/nav';
import { Rival } from '../src/ai/rival';
import { Sound } from '../src/audio/sound';
import { options, T } from '../src/config/tuning';
import { Controls, noControls } from '../src/engine/player';
import { Raid, RaidSetup } from '../src/engine/raid';
import { Stage } from '../src/engine/stage';
import { GunFile, GunRack, UNUSUAL } from '../src/entities/guns';
import { yourLook } from '../src/entities/look';
import { loadPeople, Person } from '../src/entities/people';
import { loadMachines } from '../src/entities/robots';
import { loadFire } from '../src/fx/sheet';
import { createDefaultProfile, RaidResultSummary, WeaponPlatformId } from '../src/types/game';
import { loadProps, Prop, PropKind } from '../src/world/props';
import { newEntityLight, weatherUniforms } from '../src/world/materials';
import { Valley } from '../src/world/valley';
import { Input } from '../src/controls/input';
import { RaidHud } from '../src/ui/raidHud';
import { el } from '../src/ui/dom';
import { fitLayer, playWith } from '../src/ui/scale';
import { AVERAGE, Bot, ROOKIE } from './bot';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.08, 2600);
const host = document.getElementById('game')!;
const stage = new Stage(host);
const input = new Input(stage.renderer.domElement);
const layer = el('div.ui');
host.append(layer);
fitLayer(layer);
playWith(layer, input.device);
const hud = new RaidHud(layer, input);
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
  THREE, scene, camera, stage, errors, T, options, weather: weatherUniforms, Rival, Bot, AVERAGE, ROOKIE, input, hud, sound,
  /** The raid screen is drawn and kept up to date. */
  screen: false,
  bot: null as Bot | null,
  raid: null as Raid | null,
  feed: [] as string[],
  result: null as RaidResultSummary | null,
  controls: noControls() as Controls,
  /** Decides what the thumbs do; called before every step. */
  brain: null as ((raid: Raid, c: Controls, dt: number) => void) | null,
  opened: null as unknown,
  /** How many new faces there have been, and how many were caught at their hobby. */
  met: 0,
  caught: 0,
  /** `whole`: also what the game fetches after its title. */
  async load(whole = true) {
    const t0 = performance.now();
    const all = Valley.load(stage.renderer).then(async (v) => {
      valley = v;
      if (whole) await v.rest();
    });
    await Promise.all([all, loadPeople(), GunRack.load().then((r) => (rack = r)), loadMachines(), loadProps(), loadFire()]);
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
    if (test.screen) {
      hud.show(true);
      input.setActive(true);
    }
    test.raid = new Raid(valley, nav, rack, sound, stage, scene, { loadout: p.loadout, pouch: [], weather: 'clear', mode: 'pvpve', rank: 2, free: false, ...set }, {
      onOpen: (b) => {
        test.opened = b;
        for (const i of [...b.items]) test.raid!.take(b.id, i.id);
      },
      onFeed: (t, k) => {
        test.feed.push(`${test.raid ? test.raid.time.toFixed(0) : 0}s ${t}`);
        if (test.screen) hud.feed(t, k);
      },
      onHit: (k) => test.screen && hud.hit(k),
      onMeet: () => ++test.met,
      onCaught: () => ++test.caught,
      onArm: () => undefined,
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
      if (test.screen) {
        Object.assign(input.controls, c);
        hud.update(r.hud, step);
      }
      worst = Math.max(worst, performance.now() - a);
      c.roll = c.reload = c.heal = c.use = c.talk = c.crouch = false;
      c.lookX = c.lookY = 0;
      n++;
    }
    return { frames: n, average: +((performance.now() - t0) / Math.max(1, n)).toFixed(2), worst: +worst.toFixed(1) };
  },
  /**
   * Plays like `run` and gives back what one would hear, as a WAV file: faster than real time and without a speaker.
   * `each` is called after every step, `after` when the raid is over and somebody is home again.
   */
  async listen(seconds: number, each?: (t: number) => void | Promise<void>, step = 1 / 30) {
    const c = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000);
    // It counts as running, although it stops for every step of the game.
    Object.defineProperty(c, 'state', { get: () => 'running' });
    window.AudioContext = function () {
      return c;
    } as unknown as typeof AudioContext;
    sound.unlock();
    await sound.prepare(async () => undefined);
    await sound.fetch();
    for (let i = 1; i * step < seconds - 0.1; i++) {
      void c.suspend(i * step).then(async () => {
        if (test.raid && !test.raid.over) test.run(step, step);
        else if (test.raid) {
          test.raid.dispose();
          test.raid = null;
        }
        await sound.quips.opening;
        sound.update(step);
        await each?.(i * step);
        void c.resume();
      });
    }
    return wav(await c.startRendering());
  },
  draw() {
    camera.updateProjectionMatrix();
    scene.updateMatrixWorld();
    stage.fade = test.raid?.fade ?? 0;
    stage.render(scene, camera, test.raid?.time ?? 0);
    valley.afterRender();
    const i = stage.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles };
  },
  valley: () => valley,
  rack: () => rack,
  /** Loads the unusual guns, the odd parts and what is thrown, and lets rivals carry those in `around`. */
  async guns(load: GunFile[] = [...UNUSUAL, 'sidearms', 'oddities', 'gadgets', 'paint'], around: GunFile[] = load) {
    await rack.need([...load, ...around]);
    rack.around = around;
    rack.show([...load, ...around], stage.renderer);
    return load.filter((g) => rack.has(g));
  },
  gunLight: newEntityLight(),
  makeGun(platform: WeaponPlatformId = 'carbine74') {
    return rack.assemble({ ...createDefaultProfile().loadout.weapon, platform }, test.gunLight);
  },
  makeProp: (k: PropKind) => new Prop(k),
  makePerson(armor = 3) {
    const p = new Person(yourLook(armor), true);
    p.hold(rack.assemble(createDefaultProfile().loadout.weapon, p.light));
    scene.add(p.root);
    return p;
  },
  /** Finds the ways again after solid things were added to `valley().solids`. */
  survey() {
    const t0 = performance.now();
    nav = new Nav(valley.solids);
    return Math.round(performance.now() - t0);
  },
  nav: () => nav,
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
      p.y = s.height(p.x, p.z, p.y);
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
        const h = s.height(p.x, p.z, p.y);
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

/** 16 bits, stereo. */
function wav(b: AudioBuffer): Blob {
  const n = b.length;
  const out = new Int16Array(22 + n * 2);
  const head = new DataView(out.buffer);
  const text = (at: number, s: string): void => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + n * 4, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 2, true);
  head.setUint32(24, b.sampleRate, true);
  head.setUint32(28, b.sampleRate * 4, true);
  head.setUint16(32, 4, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, n * 4, true);
  for (let ch = 0; ch < 2; ch++) {
    const x = b.getChannelData(ch);
    for (let i = 0; i < n; i++) out[22 + i * 2 + ch] = Math.max(-1, Math.min(1, x[i])) * 32767;
  }
  return new Blob([out], { type: 'audio/wav' });
}

(window as unknown as { test: typeof test }).test = test;
