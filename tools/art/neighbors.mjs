/**
 * Photographs everybody for THE NEIGHBORS, a page of Grandma's album: the face, and what they do when they think that
 * nobody is looking. The game itself is the photographer, so the pictures always show what one meets in the valley.
 *
 *   npx vite --port 5173                              (leave it running)
 *   node tools/art/neighbors.mjs [names]              (all 48 without names; about two minutes without a graphics card)
 *
 * Writes public/assets/people/neighbors.webp, all pictures on one sheet, first the faces and then the hobbies, and
 * src/config/neighbors.json: which colour goes well behind each of them, from which side one sees best what they do, and how
 * much room that takes. With names only those are photographed again. Needs Playwright (`npm i -g playwright`).
 *
 * Run it again when somebody has new clothes, another hobby, or when there is somebody new.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(`${execSync('npm root -g').toString().trim()}/`)('playwright');
const PAGE = `${process.env.PAGE ?? 'http://127.0.0.1:5173'}/dev/lab.html`;
const SHEET = 'public/assets/people/neighbors.webp';
const LIST = 'src/config/neighbors.json';
const [only] = process.argv.slice(2);

/** How wide and high a picture is, and how many stand in a row. */
const SIZE = 240;
const COLS = 12;
/** So many browsers at once. */
const HANDS = 2;

/**
 * The best moment of what they do, in seconds, and how far they are turned to the side then (0 = towards the camera).
 * Whoever is not in here is taken after 4.4 seconds and with 0.85.
 */
const BEST = {
  Anselm: { t: 7.4 }, Tove: { t: 7.4 }, Osk: {}, Ludo: { turn: -0.5 }, Petra: {}, Rike: { t: 7.4 }, Hedda: { t: 7.4, turn: 0.4 }, Vik: { turn: 0.4 }, Sanna: { turn: 1.25 },
  Amaya: { turn: 0 }, Zuri: { t: 7.4 }, Greta: { turn: -1 }, Imani: { t: 7.4, turn: 0.4 }, Wanda: { t: 1.4, turn: 0.4 }, Signe: { turn: -0.5 }, Tamsin: { turn: 0.4 },
  Ngozi: { t: 7.4 }, Runa: { t: 1.4, turn: -1 }, Vesna: { t: 1.4, turn: -0.7 }, Otto: { turn: 0.4 }, Emil: { turn: 0.4 }, Idris: { t: 7.4 }, Goran: { t: 1.4 },
  Casimir: { t: 7.4 }, Femi: { turn: 0.4 }
};

/** Runs in the page. Gives back two pictures of everybody as PNG with nothing behind them, and how much room they need. */
async function photograph({ names, best, size }) {
  const { lab } = window;
  const T = lab.THREE;
  if (!lab.valley) await lab.load(['valley', 'people', 'guns']);
  const { ownGun } = await import('/src/config/ownguns.ts');
  const { FILM } = await import('/src/engine/stage.ts');
  const guns = [...new Set(names.map((n) => ownGun(n).gun)), 'paint'];
  await lab.rack.need(guns);
  lab.rack.show(guns, lab.stage.renderer);

  const LAYER = 6;
  const STEP = 1 / 30;
  const FOV = 26;
  const HALF = Math.tan((FOV / 2) * (Math.PI / 180));
  const r = lab.stage.renderer;
  const { scene } = lab;
  // Twice as large as needed, and then made smaller: that is what makes the edges smooth.
  const big = new T.WebGLRenderTarget(size * 2, size * 2, { type: T.HalfFloatType, format: T.RGBAFormat, samples: 4 });
  const flat = new T.WebGLRenderTarget(size * 2, size * 2, { type: T.UnsignedByteType, format: T.RGBAFormat, depthBuffer: false });
  const below = new T.WebGLRenderTarget(256, 256, { type: T.UnsignedByteType, format: T.RGBAFormat });
  const cam = new T.PerspectiveCamera(FOV, 1, 0.1, 40);
  cam.layers.set(LAYER);
  const up = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1.1);
  up.layers.set(LAYER);
  const film = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: { uMap: { value: big.texture } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; ${FILM}
        void main() { vec4 c = texture2D( uMap, vUv ); gl_FragColor = vec4( pow( film( c.rgb / max( c.a, .001 ) * 1.7 ), vec3( 1.0 / 2.2 ) ), c.a ); }`
    })
  );
  film.frustumCulled = false;
  film.layers.set(LAYER);
  const developed = new T.Scene().add(film);
  const black = new T.MeshBasicMaterial({ color: 0 });
  const paper = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  };
  const read = (target) => {
    const { width: w, height: h } = target;
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(target, 0, 0, w, h, px);
    const [c, g] = paper(w, h);
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(im, 0, 0);
    return c;
  };
  const alone = (camera, target, cover = null) => {
    const { background } = scene;
    scene.background = null;
    scene.overrideMaterial = cover;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0, 0);
    r.setRenderTarget(target);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    scene.background = background;
    scene.overrideMaterial = null;
  };
  const take = () => {
    alone(cam, big);
    r.setRenderTarget(flat);
    r.clear();
    r.render(developed, cam);
    const [c, g] = paper(size, size);
    g.imageSmoothingQuality = 'high';
    g.drawImage(read(flat), 0, 0, size, size);
    r.setRenderTarget(null);
    return c.toDataURL('image/png');
  };
  let sun;
  scene.traverse((o) => {
    if (!o.isLight) return;
    o.layers.enable(LAYER);
    if (o.isDirectionalLight) sun = o;
  });
  const c = new T.Vector3();
  const V = (...a) => new T.Vector3(...a);
  /** The sun stands over the shoulder of whoever looks from this side. */
  const light = (side) => {
    sun.position.copy(sun.target.position).add(c.set(Math.sin(side + 0.75), 0.75, Math.cos(side + 0.75)).multiplyScalar(60));
    sun.color.set('#ffeedd');
    sun.intensity = 4.2;
    sun.shadow.intensity = 0;
    sun.updateMatrixWorld();
  };
  const corners = (m) => {
    m.geometry.computeBoundingBox();
    const { min, max } = m.geometry.boundingBox;
    return [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => V(x, y, z).applyMatrix4(m.matrixWorld))));
  };
  /** Everything that has to be in the picture: body, gun and things. */
  const extent = (p, h) => {
    const pts = [];
    for (const g of [h.ground, h.along, ...(p.gun ? [p.gun.group] : [])]) g.traverseVisible((m) => m.isMesh && pts.push(...corners(m)));
    for (const b of p.bones) {
      if (p.i(b.name) === undefined || !p.wp[p.i(b.name)]) continue;
      p.bone(b.name, c);
      for (const s of [-0.12, 0.12]) pts.push(V(c.x + s, c.y, c.z), V(c.x, c.y + s, c.z));
    }
    p.head(c);
    pts.push(V(c.x - 0.15, c.y + 0.2, c.z), V(c.x + 0.15, c.y + 0.2, c.z));
    return pts;
  };

  const at = V(2, 0, -5);
  at.y = lab.valley.solids.height(at.x, at.z);
  const eye = V();
  const out = {};
  for (const name of names) {
    const { t: moment, turn } = { t: 4.4, turn: 0.85, ...best[name] };
    const own = ownGun(name);
    const shots = {};
    for (const what of ['face', 'hobby']) {
      const p = new lab.Person(lab.lookOf(name, 0, '#38c070'), true);
      p.root.position.copy(at);
      const yaw = (p.root.rotation.y = what === 'hobby' ? turn : 0);
      p.stowed = true;
      if (what === 'hobby') p.hold(lab.rack.assemble({ platform: own.gun, own: own.id, optic: own.gun === 'ferro308' ? 'scope4x' : 'holo', muzzle: 'comp', barrel: 'standard', mag: 'mag30', ammo: 'fmj' }, p.light, true));
      p.light.uAmb.value.setRGB(1.15, 1.2, 1.3);
      p.light.uSunHere.value = 1;
      scene.add(p.root);
      for (let k = 0; k < 24; k++) p.update(1 / 20);
      const shown = (group) => group.traverse((m) => m.isMesh && !m.name.startsWith('shade') && m.material?.colorWrite !== false && m.layers.enable(LAYER));

      if (what === 'face') {
        scene.updateMatrixWorld(true);
        shown(p.root);
        light(0.42);
        // From the chin to the top of the hat, however high that is.
        const { geometry, skeleton } = p.mesh;
        const i = skeleton.bones.findIndex((b) => b.name === 'Head');
        const m = new T.Matrix4().copy(skeleton.boneInverses[i]).invert();
        const neck = V().setFromMatrixPosition(m);
        const q = geometry.attributes.position;
        let top = 0;
        for (let k = 0; k < q.count; k++) if (Math.abs(q.getX(k)) < 0.14 && Math.abs(q.getZ(k) - neck.z) < 0.17) top = Math.max(top, q.getY(k) - neck.y + 0.02);
        const low = Math.min(-0.17, top - 0.42);
        m.multiplyMatrices(skeleton.bones[i].matrixWorld, skeleton.boneInverses[i]);
        const mid = V(0, (low + top) / 2, 0).add(neck).applyMatrix4(m);
        cam.position.copy(mid).addScaledVector(c.set(Math.sin(0.42), 0.03, Math.cos(0.42)).normalize(), ((top - low) * m.getMaxScaleOnAxis() * 1.04) / 2 / HALF);
        cam.lookAt(mid);
        cam.updateMatrixWorld();
        shots.face = take();
        p.dispose();
        continue;
      }

      const h = new lab.Hobby(p, lab.HOBBIES[name], { sound() {}, puff() {}, eye, floor: () => at.y });
      const live = (dt) => {
        p.root.position.copy(at);
        p.root.rotation.set(0, yaw, 0);
        p.speed = p.crouch = 0;
        h.before(dt, at, yaw);
        p.update(dt);
        h.after(dt);
      };
      h.begin();
      eye.set(at.x, at.y + 1.6, at.z + 5);
      for (let t = 0; t < moment; t += STEP) live(STEP);
      scene.updateMatrixWorld(true);
      shown(p.root);
      shown(h.ground);
      light(0);
      const pts = extent(p, h);
      const box = new T.Box3().setFromPoints(pts);
      const mid = box.getCenter(V());

      // What lies under them on the ground: seen from below, and blurred.
      const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.5;
      Object.assign(up, { left: -half, right: half, top: half, bottom: -half });
      up.updateProjectionMatrix();
      up.position.set(mid.x, at.y - 0.02, mid.z);
      up.up.set(0, 0, 1);
      up.lookAt(mid.x, at.y + 5, mid.z);
      up.updateMatrixWorld();
      alone(up, below, black);
      const [soft, g] = paper(256, 256);
      const dark = read(below);
      for (const [blur, much] of [[7, 0.55], [2.5, 0.35]]) {
        g.filter = `blur(${blur}px)`;
        g.globalAlpha = much;
        g.drawImage(dark, 0, 0);
      }
      const tex = new T.CanvasTexture(soft);
      tex.flipY = false;
      const floor = new T.Mesh(new T.PlaneGeometry(half * 2, half * 2), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(mid.x, at.y + 0.004, mid.z);
      floor.layers.set(LAYER);
      floor.renderOrder = -1;
      scene.add(floor);
      floor.updateMatrixWorld();

      // As near as everything fits, and then again from there with it in the middle.
      let d = 5;
      const stand = () => {
        cam.position.set(mid.x, mid.y + 0.17 * d, mid.z + d);
        cam.lookAt(mid);
        cam.updateMatrixWorld();
      };
      for (let k = 0; k < 7; k++) {
        for (d = 1.5; d < 16; d += 0.04) {
          stand();
          if (pts.every((q) => (c.copy(q).project(cam), c.z < 1 && Math.abs(c.x) < 0.95 && Math.abs(c.y) < 0.95))) break;
        }
        const seen = new T.Box2();
        for (const q of pts) seen.expandByPoint(c.copy(q).project(cam));
        if (k === 6) break;
        mid.x += ((seen.min.x + seen.max.x) / 2) * HALF * d;
        mid.y += ((seen.min.y + seen.max.y) / 2) * HALF * d;
      }
      stand();
      eye.copy(cam.position);
      // What is flat turns to the camera.
      live(1e-4);
      scene.updateMatrixWorld(true);
      shots.hobby = take();
      floor.removeFromParent();
      floor.geometry.dispose();
      floor.material.dispose();
      tex.dispose();

      // How much room it takes in the course of a while, seen from there: to the left and right of where they stand, and above the ground.
      const lists = [[], [], []];
      for (let t = 0; t < 16; t += 0.25) {
        for (let k = 0; k < 3; k++) live(0.25 / 3);
        scene.updateMatrixWorld(true);
        const b = new T.Box3().setFromPoints(extent(p, h));
        [b.min.x - at.x, b.max.x - at.x, b.max.y - at.y].forEach((v, n) => lists[n].push(v));
      }
      // What sticks out only now and then may leave the picture.
      const most = (list, share) => +list.sort((a, b) => a - b)[Math.round((list.length - 1) * share)].toFixed(2);
      shots.room = [most(lists[0], 0.08), most(lists[1], 0.92), most(lists[2], 0.92)];
      shots.turn = turn;
      h.dispose();
      p.dispose();
    }
    out[name] = shots;
  }
  return { out, errors: lab.errors };
}

/** Runs in the page as well. Puts a white edge round everybody, as if somebody had cut them out, and lays them on one sheet. */
async function paste({ list, size, cols, sheet }) {
  /** What can be behind them. */
  const TONES = ['#e2603a', '#eaa92f', '#7fb04a', '#2ba596', '#3d86c6', '#7c63c2', '#d9578c', '#9c7a5a'];
  const load = async (src) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    return im;
  };
  const paper = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d', { willReadFrequently: true })];
  };
  const names = Object.keys(list);
  const rows = Math.ceil((names.length * 2) / cols);
  const [all, g] = paper(cols * size, rows * size);
  // What was there before stays, unless there is something new.
  if (sheet) g.drawImage(await load(sheet), 0, 0);
  const lab = ([r, g, b]) => {
    const [x, y, z] = [r, g, b].map((v) => (v / 255) ** 2.2);
    return [0.3 * x + 0.59 * y + 0.11 * z, x - y, 0.5 * (x + y) - z];
  };
  const hex = (t) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16));
  const tones = {};
  for (const [n, name] of names.entries()) {
    const shots = list[name];
    if (!shots.face) continue;
    const near = TONES.map(() => 0);
    for (const [k, what] of ['face', 'hobby'].entries()) {
      const im = await load(shots[what]);
      const [mask, m] = paper(size, size);
      m.drawImage(im, 0, 0);
      const px = m.getImageData(0, 0, size, size);
      for (let i = 0; i < px.data.length; i += 4) {
        const solid = px.data[i + 3] > 185;
        if (solid && i % 28 === 0) {
          const a = lab(px.data.subarray(i, i + 3));
          TONES.forEach((t, j) => {
            const b = lab(hex(t));
            near[j] += Math.exp(-(((a[0] - b[0]) ** 2) * 6 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) * 14);
          });
        }
        px.data[i] = px.data[i + 1] = px.data[i + 2] = 255;
        // The shadow on the ground gets no edge.
        px.data[i + 3] = solid ? 255 : 0;
      }
      m.putImageData(px, 0, 0);
      const at = n + k * names.length;
      const x = (at % cols) * size;
      const y = Math.floor(at / cols) * size;
      g.save();
      g.beginPath();
      g.rect(x, y, size, size);
      g.clip();
      g.clearRect(x, y, size, size);
      for (const far of [2.2, 4]) for (let a = 0; a < 20; a++) g.drawImage(mask, x + Math.cos((a / 20) * Math.PI * 2) * far, y + Math.sin((a / 20) * Math.PI * 2) * far);
      g.drawImage(im, x, y);
      g.restore();
    }
    // The colour that is least in the picture, but not that of a neighbor on the page.
    const taken = [1, 2, 3, 4].map((back) => tones[names[n - back]]);
    tones[name] = TONES.map((tone, j) => [near[j] + (taken.includes(tone) ? 1e6 : 0), tone]).sort((a, b) => a[0] - b[0])[0][1];
  }
  const blob = await new Promise((ok) => all.toBlob(ok, 'image/webp', 0.86));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { tones, rows, webp: btoa(text) };
}

const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const open = async () => {
  const browser = await chromium.launch({ args: flags });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', (e) => console.error(String(e)));
  await page.goto(PAGE);
  await page.waitForFunction(() => window.lab);
  return [browser, page];
};
const [browser, page] = await open();
const everybody = await page.evaluate(async () => (await import('/src/config/names.ts')).LIFTERS);
const names = only ? only.split(',') : everybody;
const hands = [[browser, page], ...(await Promise.all(Array.from({ length: Math.min(HANDS, names.length) - 1 }, open)))];
const parts = await Promise.all(hands.map(([, p], i) => p.evaluate(photograph, { names: names.filter((_, n) => n % hands.length === i), best: BEST, size: SIZE })));
for (const x of parts.flatMap((p) => p.errors)) console.error(x);
const taken = Object.assign({}, ...parts.map((p) => p.out));
const old = only && existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : null;
const list = Object.fromEntries(everybody.map((n) => [n, taken[n] ?? {}]));
const { tones, rows, webp } = await page.evaluate(paste, { list, size: SIZE, cols: COLS, sheet: old && `data:image/webp;base64,${readFileSync(SHEET, 'base64')}` });
writeFileSync(SHEET, Buffer.from(webp, 'base64'));
const who = Object.fromEntries(everybody.map((n) => [n, taken[n] ? { tone: tones[n], turn: taken[n].turn, room: taken[n].room } : old?.who[n]]).filter(([, w]) => w));
const lines = Object.entries(who).map(([n, w]) => `    "${n}": ${JSON.stringify(w)}`);
writeFileSync(LIST, `{\n  "cols": ${COLS},\n  "rows": ${rows},\n  "who": {\n${lines.join(',\n')}\n  }\n}\n`);
await Promise.all(hands.map(([b]) => b.close()));
console.log(`${names.length} people, ${Math.round((webp.length * 0.75) / 1024)} KB`);
