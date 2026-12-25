// A page for looking at the art on its own: npx vite, then /dev/lab.html. Nothing moves until lab.frame() is called.
import * as THREE from 'three';
import { Stage } from '../src/engine/stage';
import { Valley } from '../src/world/valley';
import { GunRack } from '../src/entities/guns';
import { loadPeople, Person, under } from '../src/entities/people';
import { CAST_NAMES, lookOf, read, stranger, yourLook } from '../src/entities/look';
import { Hobby, HOBBIES } from '../src/entities/hobby';
import { loadMachines, Machine } from '../src/entities/robots';
import { cutAhead } from '../src/entities/wardrobe';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.1, 2600);
const stage = new Stage(document.body);
const errors: string[] = [];
const log = console.error;
console.error = (...a) => {
  errors.push(a.map(String).join(' ').slice(0, 1500));
  log(...a);
};

const lab = {
  THREE, scene, camera, stage, errors,
  valley: null as Valley | null,
  rack: null as GunRack | null,
  people: [] as Person[],
  time: 0,
  machines: [] as Machine[],
  Person, Machine, Hobby, HOBBIES, CAST_NAMES, lookOf, read, stranger, yourLook, cutAhead, under,
  async load(what: string[]) {
    const t0 = performance.now();
    const jobs: Promise<unknown>[] = [];
    if (what.includes('valley')) jobs.push(Valley.load(stage.renderer).then((v) => {
      lab.valley = v;
      scene.add(v.group);
      scene.environment = v.environment;
      v.setWeather('clear', scene);
      return v.rest();
    }));
    if (what.includes('people')) jobs.push(loadPeople());
    if (what.includes('guns')) jobs.push(GunRack.load().then((r) => (lab.rack = r)));
    if (what.includes('robots')) jobs.push(loadMachines());
    await Promise.all(jobs);
    return Math.round(performance.now() - t0);
  },
  look(p: number[], t: number[], fov = 64) {
    camera.fov = fov;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    camera.position.set(p[0], p[1], p[2]);
    camera.lookAt(t[0], t[1], t[2]);
    camera.updateMatrixWorld();
  },
  frame(dt = 0.016, focus?: THREE.Vector3) {
    lab.time += dt;
    const f = focus ?? camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(6).add(camera.position);
    lab.valley?.update(dt, f, camera, 0);
    for (const p of lab.people) p.update(dt);
    for (const m of lab.machines) {
      m.root.position.addScaledVector(m.velocity, dt);
      m.update(dt);
    }
    scene.updateMatrixWorld();
    stage.render(scene, camera, lab.time);
    lab.valley?.afterRender();
    const i = stage.renderer.info.render;
    return { calls: i.calls, triangles: i.triangles, programs: stage.renderer.info.programs?.length };
  }
};
(window as unknown as { lab: typeof lab }).lab = lab;
