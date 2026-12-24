import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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
}

export function createProceduralMaterials(): ProceduralMaterials {
  // 1. Mediterranean Sun-Baked Earth & Gravel
  const [gC, gX] = makeCanvas(256);
  gX.fillStyle = '#9c8c72';
  gX.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 3.5;
    const tone = Math.random();
    gX.fillStyle = tone > 0.65 ? '#b3a388' : tone > 0.3 ? '#867860' : '#6c6852';
    gX.fillRect(x, y, r, r);
  }
  const groundTex = finalizeTexture(gC, 28, 28);

  // 2. Brutalist Weathered Italian Concrete
  const [cC, cX] = makeCanvas(256);
  cX.fillStyle = '#b9ae9c';
  cX.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 155 + Math.floor(Math.random() * 45);
    cX.fillStyle = `rgba(${v},${v - 7},${v - 16},0.35)`;
    cX.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  cX.strokeStyle = 'rgba(55, 50, 44, 0.42)';
  cX.lineWidth = 2;
  for (let y = 0; y <= 256; y += 64) {
    cX.beginPath();
    cX.moveTo(0, y);
    cX.lineTo(256, y);
    cX.stroke();
  }
  for (let x = 0; x <= 256; x += 128) {
    cX.beginPath();
    cX.moveTo(x, 0);
    cX.lineTo(x, 256);
    cX.stroke();
  }
  // Rain streaks
  for (let i = 0; i < 28; i++) {
    const rx = Math.random() * 256;
    cX.fillStyle = 'rgba(65, 62, 54, 0.16)';
    cX.fillRect(rx, 0, 2 + Math.random() * 4, 40 + Math.random() * 140);
  }
  const concreteTex = finalizeTexture(cC, 2, 2);

  // 3. Terracotta Ruin Wall
  const [tC, tX] = makeCanvas(256);
  tX.fillStyle = '#a8674b';
  tX.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const offset = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const shade = 135 + Math.floor(Math.random() * 42);
      tX.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.56)}, ${Math.floor(shade * 0.41)})`;
      tX.fillRect(col * 32 + offset + 1, y + 1, 30, 14);
    }
  }
  // Plastered sun patches
  for (let i = 0; i < 18; i++) {
    tX.fillStyle = 'rgba(218, 198, 168, 0.28)';
    tX.fillRect(Math.random() * 210, Math.random() * 210, 25 + Math.random() * 55, 20 + Math.random() * 45);
  }
  const terracottaTex = finalizeTexture(tC, 2, 2);

  // 4. Corrugated Oxidized Rust-Steel
  const [rC, rX] = makeCanvas(256);
  for (let x = 0; x < 256; x += 8) {
    rX.fillStyle = '#5f4335';
    rX.fillRect(x, 0, 4, 256);
    rX.fillStyle = '#80523c';
    rX.fillRect(x + 4, 0, 4, 256);
  }
  for (let i = 0; i < 900; i++) {
    rX.fillStyle = Math.random() > 0.5 ? 'rgba(155,75,35,0.34)' : 'rgba(38,44,50,0.28)';
    rX.fillRect(Math.random() * 256, Math.random() * 256, 5, 10);
  }
  const rustTex = finalizeTexture(rC, 2, 1);

  // 5. Cracked Asphalt / Spillway Road
  const [aC, aX] = makeCanvas(256);
  aX.fillStyle = '#3c4045';
  aX.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 45 + Math.floor(Math.random() * 35);
    aX.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aX.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  aX.fillStyle = 'rgba(218, 180, 72, 0.55)';
  aX.fillRect(122, 0, 12, 120);
  const tarmacTex = finalizeTexture(aC, 1, 8);

  // 6. Safety-Orange Extraction Chevron Pad
  const [eC, eX] = makeCanvas(256);
  eX.fillStyle = '#24292f';
  eX.fillRect(0, 0, 256, 256);
  eX.strokeStyle = '#f97316';
  eX.lineWidth = 14;
  eX.strokeRect(12, 12, 232, 232);
  eX.fillStyle = '#f97316';
  for (let i = -256; i < 512; i += 36) {
    eX.beginPath();
    eX.moveTo(i, 24);
    eX.lineTo(i + 16, 24);
    eX.lineTo(i - 4, 48);
    eX.lineTo(i - 20, 48);
    eX.closePath();
    eX.fill();
  }
  eX.strokeStyle = 'rgba(249,115,22,0.85)';
  eX.lineWidth = 6;
  eX.beginPath();
  eX.arc(128, 144, 54, 0, Math.PI * 2);
  eX.stroke();
  const extractTex = finalizeTexture(eC, 1, 1);

  // 7. ARC Clinical White Ceramic Plating
  const [wC, wX] = makeCanvas(256);
  wX.fillStyle = '#e6e4de';
  wX.fillRect(0, 0, 256, 256);
  wX.strokeStyle = '#3f444c';
  wX.lineWidth = 3;
  wX.strokeRect(8, 8, 240, 240);
  wX.beginPath();
  wX.moveTo(8, 128);
  wX.lineTo(248, 128);
  wX.moveTo(128, 8);
  wX.lineTo(128, 248);
  wX.stroke();
  wX.fillStyle = '#e8622a';
  wX.fillRect(18, 18, 44, 10);
  const arcTex = finalizeTexture(wC, 1, 1);

  // 8. Military Supply Crate
  const [mC, mX] = makeCanvas(128);
  mX.fillStyle = '#485442';
  mX.fillRect(0, 0, 128, 128);
  mX.strokeStyle = '#252b22';
  mX.lineWidth = 6;
  mX.strokeRect(4, 4, 120, 120);
  mX.fillStyle = '#d99b38';
  mX.fillRect(16, 54, 96, 16);
  const crateTex = finalizeTexture(mC, 1, 1);

  return {
    ground: new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.86, metalness: 0.05 }),
    terracotta: new THREE.MeshStandardMaterial({ map: terracottaTex, roughness: 0.88, metalness: 0.04 }),
    rustSteel: new THREE.MeshStandardMaterial({ map: rustTex, roughness: 0.62, metalness: 0.55 }),
    tarmac: new THREE.MeshStandardMaterial({ map: tarmacTex, roughness: 0.84, metalness: 0.08 }),
    extractPad: new THREE.MeshStandardMaterial({
      map: extractTex,
      roughness: 0.5,
      metalness: 0.25,
      emissive: new THREE.Color('#4a1d06'),
      emissiveIntensity: 0.6
    }),
    arcCeramic: new THREE.MeshStandardMaterial({ map: arcTex, roughness: 0.34, metalness: 0.28 }),
    arcDarkFrame: new THREE.MeshStandardMaterial({ color: '#1e2228', roughness: 0.45, metalness: 0.72 }),
    crateMilitary: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.68, metalness: 0.2 }),
    foliage: new THREE.MeshStandardMaterial({ color: '#4d6143', roughness: 0.9, metalness: 0.0 })
  };
}
