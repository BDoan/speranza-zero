import * as THREE from 'three';

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure-code Sobel filter deriving a real tangent-space PBR Normal Map from a grayscale height canvas.
 */
function heightToNormalCanvas(srcCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dX * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dY * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dZ * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates an HDR-like Mediterranean Golden-Hour PMREM Environment Map purely in code
 * so metallic/ceramic PBR surfaces reflect coastal sky blue above and warm Italian ochre bounce below.
 */
export function createMediterraneanEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1e3e66');
  grad.addColorStop(0.32, '#5a83a8');
  grad.addColorStop(0.47, '#e8b98a');
  grad.addColorStop(0.52, '#f5d2a4');
  grad.addColorStop(0.58, '#8d7357');
  grad.addColorStop(1.0, '#3d3328');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Bright golden-hour sun hot-spot for crisp specular highlights on ARC ceramic & gunmetal!
  const sunGrad = ctx.createRadialGradient(w * 0.68, h * 0.36, 2, w * 0.68, h * 0.36, 26);
  sunGrad.addColorStop(0, 'rgba(255, 252, 238, 1.0)');
  sunGrad.addColorStop(0.35, 'rgba(255, 224, 168, 0.85)');
  sunGrad.addColorStop(1, 'rgba(255, 200, 140, 0.0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

export interface ProceduralMaterials {
  ground: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  rustSteel: THREE.MeshStandardMaterial;
  tarmac: THREE.MeshStandardMaterial;
  extractPad: THREE.MeshStandardMaterial;
  arcCeramic: THREE.MeshStandardMaterial;
  arcDarkFrame: THREE.MeshStandardMaterial;
  crateMilitary: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  solarGlass: THREE.MeshStandardMaterial;
  rebarMetal: THREE.MeshStandardMaterial;
  bunkerWall: THREE.MeshStandardMaterial;
}

export function createProceduralMaterials(): ProceduralMaterials {
  // 1. Sculpted Mediterranean Sun-Baked Earth, Pebbles & Dry Scrub
  const [gC, gX] = makeCanvas(512);
  const [gH, gHX] = makeCanvas(512);
  gX.fillStyle = '#9c8a6e';
  gX.fillRect(0, 0, 512, 512);
  gHX.fillStyle = '#808080';
  gHX.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = 1 + Math.random() * 4.5;
    const t = Math.random();
    gX.fillStyle = t > 0.72 ? '#b8a586' : t > 0.42 ? '#87755b' : t > 0.16 ? '#6b654c' : '#584b3a';
    gX.fillRect(x, y, sz, sz);
    const hv = Math.floor(85 + t * 115);
    gHX.fillStyle = `rgb(${hv},${hv},${hv})`;
    gHX.fillRect(x, y, sz, sz);
  }
  // Subtle dry runoff fissures
  gX.strokeStyle = 'rgba(65, 53, 40, 0.25)';
  gHX.strokeStyle = 'rgb(45,45,45)';
  for (let i = 0; i < 18; i++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    gX.beginPath();
    gHX.beginPath();
    gX.moveTo(cx, cy);
    gHX.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      gX.lineTo(cx, cy);
      gHX.lineTo(cx, cy);
    }
    gX.lineWidth = 1.5;
    gHX.lineWidth = 2;
    gX.stroke();
    gHX.stroke();
  }
  const groundTex = finalizeTexture(gC, 22, 22, true);
  const groundNorm = finalizeTexture(heightToNormalCanvas(gH, 2.2), 22, 22, false);

  // 2. Brutalist Weathered Italian Concrete (Poured Formwork Panels + Tie Holes + Normal Map!)
  const [cC, cX] = makeCanvas(512);
  const [cH, cHX] = makeCanvas(512);
  cX.fillStyle = '#bcb19f';
  cX.fillRect(0, 0, 512, 512);
  cHX.fillStyle = '#929292';
  cHX.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 148 + Math.floor(Math.random() * 56);
    cX.fillStyle = `rgba(${v},${v - 8},${v - 18},0.34)`;
    cX.fillRect(x, y, 4, 3);
    const hv = 115 + Math.floor(Math.random() * 45);
    cHX.fillStyle = `rgb(${hv},${hv},${hv})`;
    cHX.fillRect(x, y, 4, 3);
  }
  // Formwork seams & tie holes
  cX.strokeStyle = 'rgba(48, 43, 37, 0.52)';
  cHX.strokeStyle = 'rgb(28,28,28)';
  cX.lineWidth = 3;
  cHX.lineWidth = 4;
  for (let y = 0; y <= 512; y += 128) {
    cX.beginPath(); cX.moveTo(0, y); cX.lineTo(512, y); cX.stroke();
    cHX.beginPath(); cHX.moveTo(0, y); cHX.lineTo(512, y); cHX.stroke();
  }
  for (let x = 0; x <= 512; x += 256) {
    cX.beginPath(); cX.moveTo(x, 0); cX.lineTo(x, 512); cX.stroke();
    cHX.beginPath(); cHX.moveTo(x, 0); cHX.lineTo(x, 512); cHX.stroke();
  }
  // Formwork bolt dimples + vertical rust water streaks
  for (let y = 64; y < 512; y += 128) {
    for (let x = 64; x < 512; x += 128) {
      cX.fillStyle = 'rgba(54, 46, 38, 0.72)';
      cX.beginPath(); cX.arc(x, y, 4, 0, Math.PI * 2); cX.fill();
      cHX.fillStyle = 'rgb(20,20,20)';
      cHX.beginPath(); cHX.arc(x, y, 5, 0, Math.PI * 2); cHX.fill();
      // Vertical weathering drip
      const drip = cX.createLinearGradient(x, y, x, y + 68);
      drip.addColorStop(0, 'rgba(92, 65, 42, 0.34)');
      drip.addColorStop(1, 'rgba(92, 65, 42, 0)');
      cX.fillStyle = drip;
      cX.fillRect(x - 3, y, 6, 68);
    }
  }
  const concreteTex = finalizeTexture(cC, 2, 2, true);
  const concreteNorm = finalizeTexture(heightToNormalCanvas(cH, 3.0), 2, 2, false);

  // 3. Sun-Bleached Italian Terracotta Brick & Peeling Ochre Plaster
  const [tC, tX] = makeCanvas(512);
  const [tH, tHX] = makeCanvas(512);
  tX.fillStyle = '#8b543b';
  tX.fillRect(0, 0, 512, 512);
  tHX.fillStyle = '#383838';
  tHX.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 24; row++) {
    const y = row * 21.33;
    const offset = (row % 2) * 24;
    for (let col = -1; col < 12; col++) {
      const shade = 132 + Math.floor(Math.random() * 54);
      tX.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.54)}, ${Math.floor(shade * 0.38)})`;
      tX.fillRect(col * 48 + offset + 2, y + 2, 44, 17);
      const bh = 165 + Math.floor(Math.random() * 50);
      tHX.fillStyle = `rgb(${bh},${bh},${bh})`;
      tHX.fillRect(col * 48 + offset + 2, y + 2, 44, 17);
    }
  }
  // Peeling warm Roman limestone stucco patches over the brick
  for (let i = 0; i < 24; i++) {
    const px = Math.random() * 440;
    const py = Math.random() * 440;
    const pw = 45 + Math.random() * 110;
    const ph = 35 + Math.random() * 90;
    tX.fillStyle = 'rgba(219, 196, 160, 0.68)';
    tX.fillRect(px, py, pw, ph);
    tHX.fillStyle = 'rgb(235,235,235)';
    tHX.fillRect(px, py, pw, ph);
  }
  const terracottaTex = finalizeTexture(tC, 2, 2, true);
  const terracottaNorm = finalizeTexture(heightToNormalCanvas(tH, 3.2), 2, 2, false);

  // 4. Corrugated Oxidized Rust-Steel Sheeting (Deep Ribbed Normal Map!)
  const [rC, rX] = makeCanvas(256);
  const [rH, rHX] = makeCanvas(256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 16) * Math.PI * 2);
    const v = Math.floor(128 + wave * 95);
    rHX.fillStyle = `rgb(${v},${v},${v})`;
    rHX.fillRect(x, 0, 1, 256);

    const baseR = Math.floor(92 + wave * 24);
    const baseG = Math.floor(62 + wave * 16);
    const baseB = Math.floor(48 + wave * 14);
    rX.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    rX.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 1600; i++) {
    rX.fillStyle = Math.random() > 0.45 ? 'rgba(176, 82, 34, 0.34)' : 'rgba(34, 42, 50, 0.35)';
    rX.fillRect(Math.random() * 256, Math.random() * 256, 6, 14);
  }
  // Cassette-futurist faded industrial stencil stripe
  rX.fillStyle = 'rgba(232, 98, 42, 0.55)';
  rX.fillRect(0, 198, 256, 18);
  const rustTex = finalizeTexture(rC, 2, 1, true);
  const rustNorm = finalizeTexture(heightToNormalCanvas(rH, 3.8), 2, 1, false);

  // 5. Cracked Italian Tarmac & Faded Center Striping
  const [aC, aX] = makeCanvas(256);
  const [aH, aHX] = makeCanvas(256);
  aX.fillStyle = '#383d42';
  aX.fillRect(0, 0, 256, 256);
  aHX.fillStyle = '#808080';
  aHX.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 42 + Math.floor(Math.random() * 38);
    aX.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aX.fillRect(x, y, 2, 2);
    const hv = 90 + Math.floor(Math.random() * 80);
    aHX.fillStyle = `rgb(${hv},${hv},${hv})`;
    aHX.fillRect(x, y, 2, 2);
  }
  aX.fillStyle = 'rgba(222, 180, 74, 0.52)';
  aX.fillRect(121, 0, 14, 130);
  // Sand drift along road edges
  const edgeGradL = aX.createLinearGradient(0, 0, 42, 0);
  edgeGradL.addColorStop(0, 'rgba(158, 138, 110, 0.85)');
  edgeGradL.addColorStop(1, 'rgba(158, 138, 110, 0)');
  aX.fillStyle = edgeGradL;
  aX.fillRect(0, 0, 42, 256);
  const edgeGradR = aX.createLinearGradient(256, 0, 214, 0);
  edgeGradR.addColorStop(0, 'rgba(158, 138, 110, 0.85)');
  edgeGradR.addColorStop(1, 'rgba(158, 138, 110, 0)');
  aX.fillStyle = edgeGradR;
  aX.fillRect(214, 0, 42, 256);
  const tarmacTex = finalizeTexture(aC, 1, 8, true);
  const tarmacNorm = finalizeTexture(heightToNormalCanvas(aH, 2.0), 1, 8, false);

  // 6. Safety-Orange Ascender Extraction Pad
  const [eC, eX] = makeCanvas(512);
  eX.fillStyle = '#20252b';
  eX.fillRect(0, 0, 512, 512);
  eX.strokeStyle = '#f97316';
  eX.lineWidth = 22;
  eX.strokeRect(20, 20, 472, 472);
  eX.fillStyle = '#f97316';
  for (let i = -512; i < 1024; i += 54) {
    eX.beginPath();
    eX.moveTo(i, 44);
    eX.lineTo(i + 24, 44);
    eX.lineTo(i - 6, 86);
    eX.lineTo(i - 30, 86);
    eX.closePath();
    eX.fill();
  }
  eX.strokeStyle = '#ff8a3d';
  eX.lineWidth = 10;
  eX.beginPath();
  eX.arc(256, 286, 118, 0, Math.PI * 2);
  eX.stroke();
  eX.beginPath();
  eX.arc(256, 286, 68, 0, Math.PI * 2);
  eX.stroke();
  const extractTex = finalizeTexture(eC, 1, 1, true);

  // 7. ARC Clinical Aerospace White Ceramic Armor (Beveled Panel Seams + Warning Stencils + Normal Map!)
  const [wC, wX] = makeCanvas(512);
  const [wH, wHX] = makeCanvas(512);
  wX.fillStyle = '#ebe8e1';
  wX.fillRect(0, 0, 512, 512);
  wHX.fillStyle = '#e0e0e0';
  wHX.fillRect(0, 0, 512, 512);

  // Subtle aerospace scuffing
  for (let i = 0; i < 1400; i++) {
    wX.fillStyle = 'rgba(70, 76, 84, 0.08)';
    wX.fillRect(Math.random() * 512, Math.random() * 512, 12, 2);
  }
  wX.strokeStyle = '#2d333b';
  wHX.strokeStyle = '#202020';
  wX.lineWidth = 4;
  wHX.lineWidth = 6;
  wX.strokeRect(14, 14, 484, 484);
  wHX.strokeRect(14, 14, 484, 484);
  wX.beginPath();
  wX.moveTo(14, 256); wX.lineTo(498, 256);
  wX.moveTo(256, 14); wX.lineTo(256, 498);
  wX.stroke();
  wHX.beginPath();
  wHX.moveTo(14, 256); wHX.lineTo(498, 256);
  wHX.moveTo(256, 14); wHX.lineTo(256, 498);
  wHX.stroke();

  // Signature ARC Raiders safety-orange & charcoal aerospace markings
  wX.fillStyle = '#e8622a';
  wX.fillRect(36, 36, 120, 22);
  wX.fillStyle = '#1f242a';
  wX.fillRect(36, 68, 72, 10);
  wX.fillRect(340, 440, 126, 18);
  const arcTex = finalizeTexture(wC, 1, 1, true);
  const arcNorm = finalizeTexture(heightToNormalCanvas(wH, 3.0), 1, 1, false);

  // 8. Military Supply Crate
  const [mC, mX] = makeCanvas(256);
  const [mH, mHX] = makeCanvas(256);
  mX.fillStyle = '#475340';
  mX.fillRect(0, 0, 256, 256);
  mHX.fillStyle = '#909090';
  mHX.fillRect(0, 0, 256, 256);
  mX.strokeStyle = '#1f261c';
  mHX.strokeStyle = '#303030';
  mX.lineWidth = 10;
  mHX.lineWidth = 12;
  mX.strokeRect(8, 8, 240, 240);
  mHX.strokeRect(8, 8, 240, 240);
  mX.fillStyle = '#e59f35';
  mX.fillRect(28, 106, 200, 32);
  mX.fillStyle = '#1f261c';
  mX.fillRect(42, 118, 84, 8);
  const crateTex = finalizeTexture(mC, 1, 1, true);
  const crateNorm = finalizeTexture(heightToNormalCanvas(mH, 2.5), 1, 1, false);

  // 9. Solar Array Photovoltaic Blue-Slate Grid
  const [sC, sX] = makeCanvas(256);
  sX.fillStyle = '#192a3d';
  sX.fillRect(0, 0, 256, 256);
  sX.strokeStyle = '#5c84a8';
  sX.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    sX.beginPath(); sX.moveTo(i, 0); sX.lineTo(i, 256); sX.stroke();
    sX.beginPath(); sX.moveTo(0, i); sX.lineTo(256, i); sX.stroke();
  }
  const solarTex = finalizeTexture(sC, 2, 1, true);

  return {
    ground: new THREE.MeshStandardMaterial({
      map: groundTex,
      normalMap: groundNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: concreteTex,
      normalMap: concreteNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.84,
      metalness: 0.06
    }),
    terracotta: new THREE.MeshStandardMaterial({
      map: terracottaTex,
      normalMap: terracottaNorm,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.88,
      metalness: 0.04
    }),
    rustSteel: new THREE.MeshStandardMaterial({
      map: rustTex,
      normalMap: rustNorm,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.56,
      metalness: 0.62
    }),
    tarmac: new THREE.MeshStandardMaterial({
      map: tarmacTex,
      normalMap: tarmacNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.78,
      metalness: 0.1
    }),
    extractPad: new THREE.MeshStandardMaterial({
      map: extractTex,
      roughness: 0.42,
      metalness: 0.35,
      emissive: new THREE.Color('#6a2808'),
      emissiveIntensity: 0.85
    }),
    arcCeramic: new THREE.MeshStandardMaterial({
      map: arcTex,
      normalMap: arcNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.24,
      metalness: 0.34,
      envMapIntensity: 1.35
    }),
    arcDarkFrame: new THREE.MeshStandardMaterial({
      color: '#1b2026',
      roughness: 0.35,
      metalness: 0.82,
      envMapIntensity: 1.25
    }),
    crateMilitary: new THREE.MeshStandardMaterial({
      map: crateTex,
      normalMap: crateNorm,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.62,
      metalness: 0.25
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: '#4a5f3f',
      roughness: 0.9,
      metalness: 0.0
    }),
    solarGlass: new THREE.MeshStandardMaterial({
      map: solarTex,
      roughness: 0.16,
      metalness: 0.75,
      envMapIntensity: 1.6
    }),
    rebarMetal: new THREE.MeshStandardMaterial({
      color: '#4c3428',
      roughness: 0.7,
      metalness: 0.68
    }),
    bunkerWall: new THREE.MeshStandardMaterial({
      map: concreteTex,
      normalMap: concreteNorm,
      color: '#5a5f66',
      roughness: 0.85,
      metalness: 0.12
    })
  };
}
