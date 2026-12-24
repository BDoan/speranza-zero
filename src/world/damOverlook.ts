import * as THREE from 'three';
import { ProceduralMaterials } from '../engine/textures';
import { LOOT_TEMPLATES, LootItem } from '../types/game';

export interface WorldBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  mesh?: THREE.Mesh;
}

export interface LootContainer {
  id: string;
  label: string;
  position: THREE.Vector3;
  opened: boolean;
  lidMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  items: LootItem[];
}

export interface ExtractionZone {
  id: string;
  name: string;
  position: THREE.Vector3;
  radius: number;
  beamMesh: THREE.Mesh;
  beaconLight: THREE.PointLight;
}

export interface DamOverlookWorld {
  group: THREE.Group;
  colliders: WorldBox[];
  obstacleMeshes: THREE.Object3D[];
  containers: LootContainer[];
  extractions: ExtractionZone[];
  dustPoints: THREE.Points;
  spawnPoints: {
    player: THREE.Vector3;
    wasps: THREE.Vector3[];
    ticks: THREE.Vector3[];
    leaper: THREE.Vector3;
    rivals: THREE.Vector3[];
  };
  bounds: number;
}

function rollCrateLoot(tier: 'standard' | 'high', seedIdx: number): LootItem[] {
  const count = tier === 'high' ? 3 : 2;
  const result: LootItem[] = [];
  for (let i = 0; i < count; i++) {
    const pool =
      tier === 'high'
        ? LOOT_TEMPLATES.filter((t) => t.rarity !== 'common')
        : LOOT_TEMPLATES;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    result.push({
      ...pick,
      id: `loot_${Date.now()}_${seedIdx}_${i}_${Math.floor(Math.random() * 9999)}`
    });
  }
  return result;
}

export function buildDamOverlookWorld(mats: ProceduralMaterials): DamOverlookWorld {
  const group = new THREE.Group();
  const colliders: WorldBox[] = [];
  const obstacleMeshes: THREE.Object3D[] = [];
  const containers: LootContainer[] = [];
  const extractions: ExtractionZone[] = [];
  const bounds = 74;

  const addSolidBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    collide = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        mesh
      });
      obstacleMeshes.push(mesh);
    }
    return mesh;
  };

  // 1. Procedural Sky Dome (Sun-baked Mediterranean Coastal Haze)
  const skyGeo = new THREE.SphereGeometry(260, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#35577a') },
      midColor: { value: new THREE.Color('#8ba3b5') },
      horizonColor: { value: new THREE.Color('#d9b68e') }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        col = mix(col, topColor, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Ground Plane & Central Spillway Asphalt Road
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mats.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 148), mats.tarmac);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 0);
  road.receiveShadow = true;
  group.add(road);

  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(140, 10), mats.tarmac);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.015, -6);
  crossRoad.receiveShadow = true;
  group.add(crossRoad);

  // 3. Perimeter Brutalist Dam Wall (North) + Perimeter Cliffs
  addSolidBox(160, 22, 8, 0, 11, -78, mats.concrete);
  // Dam buttresses
  for (let x = -60; x <= 60; x += 20) {
    addSolidBox(4, 22, 10, x, 11, -72, mats.concrete);
  }
  // Aqueduct Arches along East Ridge
  for (let z = -50; z <= 50; z += 18) {
    addSolidBox(3.5, 11, 3.5, 62, 5.5, z, mats.terracotta);
  }
  addSolidBox(4.5, 3, 120, 62, 12.5, 0, mats.terracotta, false);

  // Perimeter safety boundary walls
  addSolidBox(160, 5, 3, 0, 2.5, 78, mats.concrete);
  addSolidBox(3, 5, 160, -78, 2.5, 0, mats.concrete);
  addSolidBox(3, 5, 160, 78, 2.5, 0, mats.concrete);

  // 4. Landmark A: Terracotta Substation Ruin (West-Center, open doors/windows!)
  // Base perimeter with 3 walkable doorways
  addSolidBox(18, 6, 1.2, -26, 3, -20, mats.terracotta); // North wall
  addSolidBox(6, 6, 1.2, -32, 3, -2, mats.terracotta);   // South-left
  addSolidBox(6, 6, 1.2, -20, 3, -2, mats.terracotta);   // South-right (gap at -26)
  addSolidBox(1.2, 6, 7, -35, 3, -16, mats.terracotta);  // West-north
  addSolidBox(1.2, 6, 6, -35, 3, -5, mats.terracotta);   // West-south
  addSolidBox(1.2, 6, 7, -17, 3, -16, mats.terracotta);  // East-north
  addSolidBox(1.2, 6, 5, -17, 3, -5, mats.terracotta);   // East-south
  addSolidBox(19, 0.8, 19, -26, 6.2, -11, mats.concrete, false); // Ruined roof overhang
  // Interior cover pillars
  addSolidBox(2, 2.2, 4, -26, 1.1, -12, mats.concrete);

  // 5. Landmark B: Corrugated Relay Outpost + Tilted Orbital Radar Dish (East-Center)
  addSolidBox(12, 4.4, 1.1, 28, 2.2, -26, mats.rustSteel);
  addSolidBox(1.1, 4.4, 12, 34, 2.2, -20, mats.rustSteel);
  addSolidBox(5, 4.4, 1.1, 31, 2.2, -14, mats.rustSteel);
  addSolidBox(1.1, 4.4, 5, 22, 2.2, -23, mats.rustSteel);
  addSolidBox(13, 0.5, 13, 28, 4.6, -20, mats.rustSteel, false);
  // Tilted Radar Dish (iconic ARC Raiders retro-futurist landmark!)
  const dishPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, 5, 10), mats.concrete);
  dishPedestal.position.set(28, 7, -20);
  group.add(dishPedestal);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide })
  );
  dish.position.set(28, 11.2, -20);
  dish.rotation.set(0.75, 0.4, 0.35);
  dish.castShadow = true;
  group.add(dish);

  // 6. Landmark C: Central Broken Overpass & Sunken Tactical Courtyard
  addSolidBox(3.2, 5.5, 3.2, -9, 2.75, 12, mats.concrete);
  addSolidBox(3.2, 5.5, 3.2, 9, 2.75, 12, mats.concrete);
  addSolidBox(24, 1.4, 6, 0, 6.2, 12, mats.concrete, false); // Overhead span
  // Tactical low-cover barriers & shipping containers for kinetic dodge-roll gunfights
  const coverLayout: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [6.5, 2.6, 2.6, 14, 1.3, 28, mats.rustSteel],
    [6.5, 2.6, 2.6, -15, 1.3, 30, mats.rustSteel],
    [4.5, 1.4, 1.1, -6, 0.7, -4, mats.concrete],
    [4.5, 1.4, 1.1, 7, 0.7, -14, mats.concrete],
    [1.2, 1.5, 5.5, -2, 0.75, -34, mats.concrete],
    [5.5, 1.6, 1.2, 16, 0.8, 2, mats.concrete],
    [6.2, 2.7, 2.6, -34, 1.35, 22, mats.rustSteel],
    [6.2, 2.7, 2.6, 36, 1.35, 18, mats.rustSteel],
    [4.2, 1.5, 1.2, 2, 0.75, 36, mats.concrete],
    [5.0, 2.8, 5.0, -4, 1.4, -52, mats.terracotta],
    [6.0, 2.6, 2.6, -42, 1.3, -40, mats.rustSteel],
    [6.0, 2.6, 2.6, 40, 1.3, -46, mats.rustSteel]
  ];
  coverLayout.forEach(([w, h, d, x, y, z, mat]) => addSolidBox(w, h, d, x, y, z, mat));

  // 7. Stylized Mediterranean Cypress & Olive Scrub Clusters (visual richness, low draw calls)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.95 });
  const cypressCoords: Array<[number, number, number]> = [
    [-46, 0, 14], [-48, 0, 26], [-40, 0, -28], [-12, 0, -46],
    [16, 0, -48], [46, 0, -24], [48, 0, 8], [44, 0, 34],
    [-26, 0, 48], [26, 0, 46], [-52, 0, -6], [52, 0, -40]
  ];
  cypressCoords.forEach(([x, , z]) => {
    const h = 7 + Math.random() * 4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.2, 6), trunkMat);
    trunk.position.set(x, 1.1, z);
    group.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.35, h, 7), mats.foliage);
    crown.position.set(x, 2.2 + h * 0.45, z);
    crown.castShadow = true;
    group.add(crown);
  });

  // 8. Interactive Scavenge Containers (10 across the sector)
  const crateSpots: Array<{ pos: [number, number]; label: string; tier: 'standard' | 'high' }> = [
    { pos: [-26, -15], label: 'Substation Weapon Locker', tier: 'high' },
    { pos: [-22, -7], label: 'Medical Supply Case', tier: 'standard' },
    { pos: [28, -21], label: 'Relay Orbital Telemetry Box', tier: 'high' },
    { pos: [30, -16], label: 'Speranza Field Cache', tier: 'standard' },
    { pos: [0, -54], label: 'Dam Spillway ARC Vault', tier: 'high' },
    { pos: [14, 24], label: 'Roadside Supply Crate', tier: 'standard' },
    { pos: [-15, 26], label: 'Raider Drop Footlocker', tier: 'standard' },
    { pos: [-34, 18], label: 'West Yard Alloy Crate', tier: 'standard' },
    { pos: [36, 14], label: 'East Aqueduct Salvage', tier: 'high' },
    { pos: [-4, 12], label: 'Overpass Emergency Kit', tier: 'standard' }
  ];

  const beaconMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
  crateSpots.forEach((spot, idx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.0), mats.crateMilitary);
    base.position.set(spot.pos[0], 0.425, spot.pos[1]);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.04), mats.crateMilitary);
    lid.position.set(spot.pos[0], 0.92, spot.pos[1]);
    lid.castShadow = true;
    group.add(lid);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), beaconMat.clone());
    beacon.position.set(spot.pos[0], 1.55, spot.pos[1]);
    group.add(beacon);

    colliders.push({
      minX: spot.pos[0] - 0.8,
      maxX: spot.pos[0] + 0.8,
      minY: 0,
      maxY: 1.0,
      minZ: spot.pos[1] - 0.55,
      maxZ: spot.pos[1] + 0.55,
      mesh: base
    });

    containers.push({
      id: `crate_${idx}`,
      label: spot.label,
      position: new THREE.Vector3(spot.pos[0], 0.5, spot.pos[1]),
      opened: false,
      lidMesh: lid,
      beaconMesh: beacon,
      items: rollCrateLoot(spot.tier, idx)
    });
  });

  // 9. Two Ascender Extraction Pads (North-West & North-East)
  const extractDefs: Array<{ id: string; name: string; pos: [number, number] }> = [
    { id: 'ext_nw', name: 'Ascender Tube ALPHA (NW)', pos: [-46, -54] },
    { id: 'ext_ne', name: 'Ascender Tube BRAVO (NE)', pos: [46, -54] }
  ];

  extractDefs.forEach((def) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.25, 8.4), mats.extractPad);
    pad.position.set(def.pos[0], 0.125, def.pos[1]);
    pad.receiveShadow = true;
    group.add(pad);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.35, 6.2, 8), mats.arcDarkFrame);
    tower.position.set(def.pos[0] + 3.6, 3.1, def.pos[1] - 3.6);
    group.add(tower);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#f97316' })
    );
    bulb.position.set(def.pos[0] + 3.6, 6.4, def.pos[1] - 3.6);
    group.add(bulb);

    const beamMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 58, 16, 1, true), beamMat);
    beamMesh.position.set(def.pos[0], 29, def.pos[1]);
    group.add(beamMesh);

    const beaconLight = new THREE.PointLight('#f97316', 14, 24);
    beaconLight.position.set(def.pos[0], 4.5, def.pos[1]);
    group.add(beaconLight);

    extractions.push({
      id: def.id,
      name: def.name,
      position: new THREE.Vector3(def.pos[0], 0, def.pos[1]),
      radius: 4.8,
      beamMesh,
      beaconLight
    });
  });

  // 10. Floating Atmospheric Mediterranean Dust Motes
  const dustCount = 220;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 140;
    dustPos[i * 3 + 1] = 1 + Math.random() * 14;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: '#ebd7b7',
    size: 0.24,
    transparent: true,
    opacity: 0.55
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  return {
    group,
    colliders,
    obstacleMeshes,
    containers,
    extractions,
    dustPoints,
    bounds,
    spawnPoints: {
      player: new THREE.Vector3(0, 0, 56),
      wasps: [
        new THREE.Vector3(-24, 6.5, -14),
        new THREE.Vector3(26, 7.2, -18),
        new THREE.Vector3(4, 6.8, -42)
      ],
      ticks: [
        new THREE.Vector3(-12, 0, 22),
        new THREE.Vector3(15, 0, 18),
        new THREE.Vector3(-28, 0, 4),
        new THREE.Vector3(22, 0, -4)
      ],
      leaper: new THREE.Vector3(0, 0, -32),
      rivals: [
        new THREE.Vector3(-34, 0, -28),
        new THREE.Vector3(34, 0, 4)
      ]
    }
  };
}

export function resolveCircleWorldCollision(
  pos: THREE.Vector3,
  radius: number,
  colliders: WorldBox[],
  bounds: number
): void {
  pos.x = Math.max(-bounds, Math.min(bounds, pos.x));
  pos.z = Math.max(-bounds, Math.min(bounds, pos.z));

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.maxY < 0.25) continue;
    const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        // Inside box fallback: push out nearest edge
        const dL = Math.abs(pos.x - b.minX);
        const dR = Math.abs(b.maxX - pos.x);
        const dT = Math.abs(pos.z - b.minZ);
        const dB = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) pos.x = b.minX - radius;
        else if (m === dR) pos.x = b.maxX + radius;
        else if (m === dT) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }
}
