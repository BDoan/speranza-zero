// The dogs on their own: npx vite, then /dev/dog.html. Nothing moves until dogs.shot() is called.
import * as THREE from 'three';
import { Breed, BREEDS } from '../src/config/dogs';
import { Doing, Dog } from '../src/entities/dog';
import { Stage } from '../src/engine/stage';
import { installHaze, SUN_DIR } from '../src/world/materials';
import { makeEnvironment } from '../src/world/valley';
import { assets } from '../src/assets/loader';

installHaze();
const stage = new Stage(document.body);
const scene = new THREE.Scene();
const eye = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
const sun = new THREE.DirectionalLight('#ffdca8', 4.4);
sun.position.copy(SUN_DIR).multiplyScalar(20);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 50 });
sun.shadow.normalBias = 0.02;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 0.9 }));
floor.receiveShadow = true;
scene.background = new THREE.Color('#8fa4b4');
scene.add(sun, floor);
const ready = assets.binary('sky/env.bin').then((b) => (scene.environment = makeEnvironment(stage.renderer, b)));

const dogs = {
  errors: [] as string[],
  /** Draws these dogs, each after so many seconds of doing something: [breed, doing, speed, seconds, turn, joy]. */
  shot: async (list: [Breed, Doing, number, number, number, number?][], camera: [number, number, number, number, number, number, number], apart = 1.5) => {
    await ready;
    const [x, y, z, tx, ty, tz, fov] = camera;
    eye.fov = fov;
    eye.aspect = innerWidth / innerHeight;
    eye.updateProjectionMatrix();
    eye.position.set(x, y, z);
    eye.lookAt(tx, ty, tz);
    eye.updateMatrixWorld();
    const all: Dog[] = [];
    for (const [i, [breed, doing, speed, seconds, turn, joy = 0.4]] of list.entries()) {
      const d = await Dog.load(breed);
      d.root.position.set((i - (list.length - 1) / 2) * apart, 0, 0);
      d.root.rotation.y = turn;
      [d.doing, d.speed, d.joy] = [doing, speed, joy];
      scene.add(d.root);
      for (let t = 0; t < seconds; t += 1 / 60) d.update(1 / 60);
      d.detail(eye.position.distanceTo(d.root.position));
      all.push(d);
    }
    scene.updateMatrixWorld(true);
    eye.layers.enable(7);
    stage.render(scene, eye, 1);
    for (const d of all) d.dispose();
  },
  BREEDS,
  THREE
};
Object.assign(window, { dogs });
document.body.dataset.ready = '1';
