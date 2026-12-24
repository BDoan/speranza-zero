import * as THREE from 'three';
import { ProceduralMaterials } from '../engine/textures';
import { LOOT_TEMPLATES, LootItem, WeatherCondition } from '../types/game';

export interface WorldBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  mesh?: THREE.Mesh;
}

export interface ShelterZone {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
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
  weather: WeatherCondition;
  colliders: WorldBox[];
  obstacleMeshes: THREE.Object3D[];
  containers: LootContainer[];
  extractions: ExtractionZone[];
  shelterZones: ShelterZone[];
  brazierLights: THREE.PointLight[];
  dustPoints: THREE.Points;
  weatherPoints: THREE.Points | null;
  smokePuffs: THREE.Mesh[];
  dropPodStrobe: THREE.PointLight;
  skyUniforms: { uTime: { value: number }; uLightning: { value: number } };
  grassUniforms: { uTime: { value: number } };
  getHeightAt: (x: number, z: number) => number;
  spawnPoints: {
    player: THREE.Vector3;
    wasps: THREE.Vector3[];
    ticks: THREE.Vector3[];
    fireflies: THREE.Vector3[];
    comets: THREE.Vector3[];
    leaper: THREE.Vector3;
    bastion: THREE.Vector3;
    rivals: THREE.Vector3[];
  };
  bounds: number;
}

/**
 * Analytic sculpted Mediterranean Dam Overlook heightfield.
 * Keeps roadways, Substation, Relay Outpost, and Ascender pads graded flush,
 * while sculpting natural rolling hills, gullies, and surrounding Apennine slopes!
 */
export function sampleDamTerrainHeight(x: number, z: number): number {
  // Smooth flat zones mask around roads and major structures
  const nearNorthSouthRoad = Math.max(0, 1 - Math.abs(x) / 11);
  const nearCrossRoad = Math.max(0, 1 - Math.abs(z + 6) / 9);
  const nearSubstation = Math.max(0, 1 - Math.hypot(x + 26, z + 11) / 16);
  const nearRelay = Math.max(0, 1 - Math.hypot(x - 28, z + 20) / 14);
  const nearAlpha = Math.max(0, 1 - Math.hypot(x + 46, z + 54) / 12);
  const nearBravo = Math.max(0, 1 - Math.hypot(x - 46, z + 54) / 12);
  const nearSpawn = Math.max(0, 1 - Math.hypot(x, z - 56) / 12);
  const nearPod = Math.max(0, 1 - Math.hypot(x - 10, z + 30) / 8);

  const flatMask = Math.min(
    1,
    Math.max(nearNorthSouthRoad, nearCrossRoad, nearSubstation, nearRelay, nearAlpha, nearBravo, nearSpawn)
  );

  // Subtle rolling interior hills
  const undulation =
    Math.sin(x * 0.055) * Math.cos(z * 0.05) * 1.65 +
    Math.sin(x * 0.12 + z * 0.09) * 0.55;

  // Scorched impact crater depression around the crashed ARC Drop-Pod at (10, -30)
  const podDist = Math.hypot(x - 10, z + 30);
  const crater = podDist < 7 ? -Math.cos((podDist / 7) * Math.PI * 0.5) * 0.85 : 0;

  // Dramatic outer Apennine mountain rim outside playable sector (|x|>75 or |z|>75)
  const edgeDist = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 76);
  const mountainRim =
    edgeDist > 0
      ? Math.pow(edgeDist * 0.14, 1.55) * (2.6 + Math.sin(x * 0.06) * 1.1 + Math.cos(z * 0.07) * 0.9)
      : 0;

  return undulation * (1 - flatMask * 0.92) + crater * (1 - nearPod * 0.1) + mountainRim;
}

function rollCrateLoot(tier: 'standard' | 'high', seedIdx: number, weather: WeatherCondition): LootItem[] {
  const bonusMult = weather === 'hurricane' ? 1.5 : weather === 'cold_snap' ? 1.35 : 1.0;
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
      value: Math.round(pick.value * bonusMult),
      id: `loot_${Date.now()}_${seedIdx}_${i}_${Math.floor(Math.random() * 9999)}`
    });
  }
  return result;
}

function createCurvedArchMesh(
  spanWidth: number,
  totalHeight: number,
  depth: number,
  archRadius: number,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  const hw = spanWidth / 2;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, totalHeight);
  shape.lineTo(-hw, totalHeight);
  shape.closePath();

  // Semicircular Italian aqueduct cutout
  const archHole = new THREE.Path();
  const springY = Math.max(1.5, totalHeight - archRadius - 2.2);
  archHole.moveTo(-archRadius, 0);
  archHole.lineTo(-archRadius, springY);
  archHole.absarc(0, springY, archRadius, Math.PI, 0, true);
  archHole.lineTo(archRadius, 0);
  archHole.closePath();
  shape.holes.push(archHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2
  });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildDamOverlookWorld(
  mats: ProceduralMaterials,
  weather: WeatherCondition = 'clear'
): DamOverlookWorld {
  const group = new THREE.Group();
  const colliders: WorldBox[] = [];
  const obstacleMeshes: THREE.Object3D[] = [];
  const containers: LootContainer[] = [];
  const extractions: ExtractionZone[] = [];
  const brazierLights: THREE.PointLight[] = [];
  const smokePuffs: THREE.Mesh[] = [];
  const bounds = 74;

  const shelterZones: ShelterZone[] = [
    { name: 'Substation Ruin Shelter', minX: -35.5, maxX: -16.5, minZ: -20.5, maxZ: -1.5 },
    { name: 'Relay Outpost Shelter', minX: 21.5, maxX: 34.5, minZ: -26.5, maxZ: -13.5 },
    { name: 'Drop-Pod Thermal Crater', minX: 4.5, maxX: 15.5, minZ: -35.5, maxZ: -24.5 }
  ];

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

  // 1. Weather-Adaptive GLSL Sky Dome (Clear Sunset / Cold Snap Alpine / Shrouded Sky Hurricane + Lightning!)
  const skyUniforms = { uTime: { value: 0 }, uLightning: { value: 0 } };
  const skyPalette =
    weather === 'cold_snap'
      ? { zenith: '#233b52', mid: '#6e8ba3', horizon: '#cfe1ee', sunGlow: '#e8f4ff', cloudSpeed: 0.015, cloudDense: 0.62 }
      : weather === 'hurricane'
        ? { zenith: '#0d1522', mid: '#263447', horizon: '#526273', sunGlow: '#9cb0c4', cloudSpeed: 0.048, cloudDense: 0.85 }
        : { zenith: '#1f4268', mid: '#6f96b3', horizon: '#e6b888', sunGlow: '#fff2cc', cloudSpeed: 0.008, cloudDense: 0.55 };

  const skyGeo = new THREE.SphereGeometry(285, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: skyUniforms.uTime,
      uLightning: skyUniforms.uLightning,
      uCloudSpeed: { value: skyPalette.cloudSpeed },
      uCloudDense: { value: skyPalette.cloudDense },
      sunDir: { value: new THREE.Vector3(0.55, 0.34, -0.76).normalize() },
      zenithColor: { value: new THREE.Color(skyPalette.zenith) },
      midSkyColor: { value: new THREE.Color(skyPalette.mid) },
      horizonColor: { value: new THREE.Color(skyPalette.horizon) },
      sunGlowColor: { value: new THREE.Color(skyPalette.sunGlow) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uLightning;
      uniform float uCloudSpeed;
      uniform float uCloudDense;
      uniform vec3 sunDir;
      uniform vec3 zenithColor;
      uniform vec3 midSkyColor;
      uniform vec3 horizonColor;
      uniform vec3 sunGlowColor;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midSkyColor, smoothstep(0.0, 0.28, h));
        col = mix(col, zenithColor, smoothstep(0.24, 0.85, h));

        float sunDot = max(dot(d, normalize(sunDir)), 0.0);
        col += sunGlowColor * pow(sunDot, 12.0) * 0.42;
        col += sunGlowColor * 1.4 * smoothstep(0.9965, 0.9992, sunDot);

        if (d.y > 0.03) {
          vec2 uv = d.xz / (d.y + 0.22) * 1.45 + vec2(uTime * uCloudSpeed, -uTime * uCloudSpeed * 0.5);
          float cl = fbm(uv);
          float mask = smoothstep(0.38, 0.78, cl) * smoothstep(0.03, 0.22, d.y);
          vec3 cloudCol = mix(horizonColor * 0.95, sunGlowColor * 1.02, pow(sunDot, 2.0));
          col = mix(col, cloudCol, mask * uCloudDense);
        }

        // Dynamic Hurricane Sheet Lightning Flash across storm cloud bank!
        col += vec3(0.75, 0.86, 1.0) * uLightning * (0.45 + 0.55 * smoothstep(0.0, 0.6, h));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Distant Colossal Orbital Ring / Ruined Spaceport Megastructure on the Northern Horizon!
  const distantMat = new THREE.MeshStandardMaterial({
    color: weather === 'cold_snap' ? '#5e7080' : '#4e5d6c',
    roughness: 0.7,
    metalness: 0.4,
    fog: true
  });
  const megaArc = new THREE.Mesh(new THREE.TorusGeometry(130, 3.6, 8, 48, Math.PI * 0.72), distantMat);
  megaArc.position.set(-20, -18, -210);
  megaArc.rotation.set(0.18, 0.22, 0.42);
  group.add(megaArc);
  const megaSpire = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 6.8, 95, 8), distantMat);
  megaSpire.position.set(86, 36, -185);
  megaSpire.rotation.z = 0.14;
  group.add(megaSpire);

  // 2. Sculpted 3D Vertex-Displaced Mediterranean Terrain Mesh (with Weather Biome Vertex Colors!)
  const terrainSize = 310;
  const segs = 92;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(weather === 'cold_snap' ? '#d4e2ec' : weather === 'hurricane' ? '#7a7265' : '#c5b293');
  const cOlive = new THREE.Color(weather === 'cold_snap' ? '#95adb9' : weather === 'hurricane' ? '#565c4b' : '#7f8061');
  const cRock = new THREE.Color(weather === 'cold_snap' ? '#c8d6e0' : '#7c7165');
  const cScorch = new THREE.Color('#302c28');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = sampleDamTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    const podDist = Math.hypot(vx - 10, vz + 30);
    if (podDist < 8.5) {
      tmpColor.copy(cScorch).lerp(cSand, Math.max(0, (podDist - 3.5) / 5));
    } else if (vy > 3.2) {
      tmpColor.copy(cRock);
    } else if (vy < -0.35) {
      tmpColor.copy(cOlive);
    } else {
      const blend = (Math.sin(vx * 0.08) * Math.cos(vz * 0.08) + 1) * 0.5;
      tmpColor.copy(cSand).lerp(cOlive, blend * 0.48);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const ground = new THREE.Mesh(terrainGeo, mats.ground);
  ground.receiveShadow = true;
  group.add(ground);

  // Graded Cracked Tarmac Roadway Strips
  const road = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 148), mats.tarmac);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.07, 0);
  road.receiveShadow = true;
  group.add(road);

  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(142, 9.5), mats.tarmac);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.06, -6);
  crossRoad.receiveShadow = true;
  group.add(crossRoad);

  // 3. Brutalist Hydroelectric Dam Megastructure (North) with Angled Spillway Chutes & Shimmer Basin!
  addSolidBox(162, 24, 9, 0, 12, -79, mats.concrete);
  // Sloped spillway apron ribs + dark turbine gates
  for (let x = -56; x <= 56; x += 16) {
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(3.8, 26, 12), mats.concrete);
    buttress.position.set(x, 11, -72.5);
    buttress.rotation.x = 0.24;
    buttress.castShadow = true;
    buttress.receiveShadow = true;
    group.add(buttress);
    colliders.push({
      minX: x - 2.1, maxX: x + 2.1, minY: 0, maxY: 22, minZ: -77, maxZ: -67, mesh: buttress
    });
    obstacleMeshes.push(buttress);

    // Turbine intake floodgate arch
    const gate = new THREE.Mesh(new THREE.BoxGeometry(8, 5.5, 1.5), mats.arcDarkFrame);
    gate.position.set(x + 8, 3.2, -74.2);
    group.add(gate);
  }
  // Reflective shallow dam runoff basin strip at base of spillway
  const waterPool = new THREE.Mesh(
    new THREE.PlaneGeometry(136, 12),
    new THREE.MeshStandardMaterial({
      color: '#2c5468',
      roughness: 0.12,
      metalness: 0.72,
      envMapIntensity: 1.8
    })
  );
  waterPool.rotation.x = -Math.PI / 2;
  waterPool.position.set(0, 0.09, -68);
  group.add(waterPool);

  // True Curved Roman-Industrial Aqueduct Colonnade along East Ridge!
  for (let z = -48; z <= 48; z += 16) {
    const arch = createCurvedArchMesh(16, 14, 3.6, 5.4, mats.terracotta);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(62, sampleDamTerrainHeight(62, z) - 0.5, z);
    group.add(arch);
    // Solid colliders only on the pier legs so players can run UNDER the curved arches!
    addSolidBox(3.6, 10, 4.2, 62, 5, z - 8, mats.terracotta, true).visible = false;
  }

  // Low weathered perimeter boundary concrete walls
  addSolidBox(160, 4.5, 3, 0, 2.2, 78, mats.concrete);
  addSolidBox(3, 4.5, 160, -78, 2.2, 0, mats.concrete);
  addSolidBox(3, 4.5, 160, 78, 2.2, 0, mats.concrete);

  // 4. Landmark A: Terracotta Substation Ruin (West-Center) + Broken Rebar + Glowing CRT Console!
  addSolidBox(18, 6.2, 1.2, -26, 3.1, -20, mats.terracotta);
  addSolidBox(6, 6.2, 1.2, -32, 3.1, -2, mats.terracotta);
  addSolidBox(6, 6.2, 1.2, -20, 3.1, -2, mats.terracotta);
  addSolidBox(1.2, 6.2, 7, -35, 3.1, -16, mats.terracotta);
  addSolidBox(1.2, 6.2, 6, -35, 3.1, -5, mats.terracotta);
  addSolidBox(1.2, 6.2, 7, -17, 3.1, -16, mats.terracotta);
  addSolidBox(1.2, 6.2, 5, -17, 3.1, -5, mats.terracotta);
  // Slanted terracotta roof slab + protruding rusted rebar rods
  addSolidBox(19.5, 0.7, 19.5, -26, 6.4, -11, mats.concrete, false);
  for (let r = 0; r < 6; r++) {
    const rebar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 5), mats.rebarMetal);
    rebar.position.set(-16.5, 6.5, -18 + r * 2.5);
    rebar.rotation.z = -1.2 + (r % 2) * 0.25;
    group.add(rebar);
  }
  addSolidBox(2, 2.2, 4, -26, 1.1, -12, mats.concrete);

  // Cassette-Futurist Glowing Amber CRT Bunker Terminal inside Substation
  const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 0.9), mats.arcDarkFrame);
  consoleBody.position.set(-32.5, 0.7, -17.5);
  group.add(consoleBody);
  const crtScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.85, 0.55),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' })
  );
  crtScreen.position.set(-32.5, 1.05, -17.02);
  group.add(crtScreen);

  // 5. Landmark B: Corrugated Relay Outpost + Tilted Orbital Dish + Photovoltaic Solar Arrays!
  addSolidBox(12, 4.4, 1.1, 28, 2.2, -26, mats.rustSteel);
  addSolidBox(1.1, 4.4, 12, 34, 2.2, -20, mats.rustSteel);
  addSolidBox(5, 4.4, 1.1, 31, 2.2, -14, mats.rustSteel);
  addSolidBox(1.1, 4.4, 5, 22, 2.2, -23, mats.rustSteel);
  addSolidBox(13, 0.5, 13, 28, 4.6, -20, mats.rustSteel, false);

  // Tilted Retro-Futurist Orbital Telemetry Dish
  const dishPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.1, 5.2, 10), mats.concrete);
  dishPedestal.position.set(28, 7.1, -20);
  group.add(dishPedestal);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(5.8, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    mats.arcCeramic
  );
  dish.material = (mats.arcCeramic.clone() as THREE.MeshStandardMaterial);
  (dish.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  dish.position.set(28, 11.4, -20);
  dish.rotation.set(0.78, 0.42, 0.34);
  dish.castShadow = true;
  group.add(dish);
  // Central receiver needle + blinking HDR beacon on dish
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 4.2, 6), mats.arcDarkFrame);
  needle.position.set(29.8, 12.6, -18.1);
  needle.rotation.set(0.78, 0.42, 0.34);
  group.add(needle);

  // Tilted Solar Collector Arrays (glinting blue-slate mirrors reflecting golden sky!)
  const solarSpots: Array<[number, number]> = [[20, -34], [28, -34], [36, -34], [-22, 38], [-30, 38]];
  solarSpots.forEach(([sx, sz]) => {
    const sy = sampleDamTerrainHeight(sx, sz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6), mats.arcDarkFrame);
    post.position.set(sx, sy + 1.1, sz);
    group.add(post);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 2.8), mats.solarGlass);
    panel.position.set(sx, sy + 2.2, sz);
    panel.rotation.x = 0.42;
    panel.castShadow = true;
    group.add(panel);
    colliders.push({ minX: sx - 2.5, maxX: sx + 2.5, minY: sy, maxY: sy + 2.8, minZ: sz - 1.3, maxZ: sz + 1.3, mesh: panel });
    obstacleMeshes.push(panel);
  });

  // 6. Landmark C: Crashed Smoking Orbital ARC Drop-Pod (Center-East Crater!)
  const podGroup = new THREE.Group();
  podGroup.position.set(10, sampleDamTerrainHeight(10, -30) + 1.1, -30);
  podGroup.rotation.set(0.45, 0.3, -0.35);
  const podHull = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5.2, 8), mats.arcCeramic);
  podHull.castShadow = true;
  podGroup.add(podHull);
  const podCollar = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 1.1, 8), mats.arcDarkFrame);
  podCollar.position.y = -1.3;
  podGroup.add(podCollar);
  const podCoreGlow = new THREE.Mesh(
    new THREE.TorusGeometry(1.4, 0.14, 8, 16),
    new THREE.MeshBasicMaterial({ color: '#ff6b1a' })
  );
  podCoreGlow.rotation.x = Math.PI / 2;
  podCoreGlow.position.y = -0.5;
  podGroup.add(podCoreGlow);
  group.add(podGroup);
  colliders.push({ minX: 7.8, maxX: 12.2, minY: -1, maxY: 4.5, minZ: -32.2, maxZ: -27.8, mesh: podHull });
  obstacleMeshes.push(podHull);

  const dropPodStrobe = new THREE.PointLight('#ff6b1a', 18, 22);
  dropPodStrobe.position.set(10, 2.8, -30);
  group.add(dropPodStrobe);

  // Rising smoke plumes above crashed ARC Drop-Pod
  const smokeMat = new THREE.MeshStandardMaterial({
    color: '#2e2b29',
    transparent: true,
    opacity: 0.48,
    roughness: 1.0,
    depthWrite: false
  });
  for (let i = 0; i < 8; i++) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + Math.random() * 0.5, 0), smokeMat);
    puff.position.set(10 + (Math.random() - 0.5) * 1.4, 2.4 + i * 1.7, -30 + (Math.random() - 0.5) * 1.4);
    puff.userData.smokeOffset = i * 0.9;
    group.add(puff);
    smokePuffs.push(puff);
  }

  // 7. Central Broken Overpass Arch & Tactical Cover Containers
  const overpassArch = createCurvedArchMesh(22, 8.2, 5.5, 7.6, mats.concrete);
  overpassArch.position.set(0, 0, 12);
  group.add(overpassArch);
  addSolidBox(3.4, 6, 5.5, -9.2, 3, 12, mats.concrete, true).visible = false;
  addSolidBox(3.4, 6, 5.5, 9.2, 3, 12, mats.concrete, true).visible = false;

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
  coverLayout.forEach(([w, h, d, x, y, z, mat]) => {
    const gy = sampleDamTerrainHeight(x, z);
    addSolidBox(w, h, d, x, gy + y, z, mat);
  });

  // 8. Sculpted Mediterranean Umbrella Stone Pines (Pinus pinea) & Tuscan Cypresses!
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#584231', roughness: 0.95 });
  const pineCanopyMat = new THREE.MeshStandardMaterial({ color: '#3b5134', roughness: 0.88 });
  const treeSpots: Array<[number, number, 'pine' | 'cypress']> = [
    [-46, 14, 'pine'], [-48, 26, 'cypress'], [-40, -28, 'pine'], [-12, -46, 'cypress'],
    [16, -48, 'pine'], [46, -24, 'cypress'], [48, 8, 'pine'], [44, 34, 'pine'],
    [-26, 48, 'pine'], [26, 46, 'cypress'], [-52, -6, 'cypress'], [52, -40, 'pine'],
    [-16, 44, 'cypress'], [34, 36, 'pine'], [-56, 38, 'pine'], [54, 24, 'cypress']
  ];
  treeSpots.forEach(([x, z, kind]) => {
    const ty = sampleDamTerrainHeight(x, z);
    if (kind === 'pine') {
      const h = 7.5 + Math.random() * 2.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, h, 7), trunkMat);
      trunk.position.set(x, ty + h * 0.5, z);
      trunk.rotation.z = (Math.random() - 0.5) * 0.08;
      trunk.castShadow = true;
      group.add(trunk);
      // Signature tiered flat-topped Italian Stone Pine umbrella canopy!
      for (let tier = 0; tier < 3; tier++) {
        const canopy = new THREE.Mesh(
          new THREE.DodecahedronGeometry(2.6 - tier * 0.45, 1),
          pineCanopyMat
        );
        canopy.scale.set(1.45, 0.45, 1.35);
        canopy.position.set(x + (tier - 1) * 0.55, ty + h + tier * 0.72, z + (tier % 2 - 0.5) * 0.4);
        canopy.castShadow = true;
        group.add(canopy);
      }
    } else {
      const h = 8 + Math.random() * 3.5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.2, 6), trunkMat);
      trunk.position.set(x, ty + 1.1, z);
      group.add(trunk);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.25, h, 7), mats.foliage);
      crown.position.set(x, ty + 2.2 + h * 0.45, z);
      crown.castShadow = true;
      group.add(crown);
    }
  });

  // 9. 650 GPU-Instanced Swaying Dry Mediterranean Grass Tufts (Single Draw Call!)
  const grassUniforms = { uTime: { value: 0 } };
  const bladeGeo = new THREE.PlaneGeometry(0.55, 0.85, 1, 2);
  bladeGeo.translate(0, 0.42, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#9c8f5e',
    roughness: 0.92,
    side: THREE.DoubleSide
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float sway = sin(uTime * 2.1 + instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.28) * 0.16 * position.y;
         transformed.x += sway;`
      );
  };
  const grassCount = 650;
  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  const dummy = new THREE.Object3D();
  let placed = 0;
  for (let i = 0; i < grassCount * 2 && placed < grassCount; i++) {
    const gx = (Math.random() - 0.5) * 142;
    const gz = (Math.random() - 0.5) * 142;
    // Keep grass off the asphalt roads and extraction pads
    if (Math.abs(gx) < 8 || Math.abs(gz + 6) < 6) continue;
    const gy = sampleDamTerrainHeight(gx, gz);
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set(0, Math.random() * Math.PI, 0);
    const sc = 0.7 + Math.random() * 0.85;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placed++, dummy.matrix);
  }
  grassInst.count = placed;
  grassInst.instanceMatrix.needsUpdate = true;
  group.add(grassInst);

  // 10. Interactive Scavenge Containers (10 across Dam Overlook, terrain-aligned!)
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
    { pos: [13, -27], label: 'Crashed Drop-Pod Core Cache', tier: 'high' }
  ];

  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ffad33' });
  crateSpots.forEach((spot, idx) => {
    const cy = sampleDamTerrainHeight(spot.pos[0], spot.pos[1]);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.0), mats.crateMilitary);
    base.position.set(spot.pos[0], cy + 0.425, spot.pos[1]);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 1.04), mats.crateMilitary);
    lid.position.set(spot.pos[0], cy + 0.92, spot.pos[1]);
    lid.castShadow = true;
    group.add(lid);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), beaconMat.clone());
    beacon.position.set(spot.pos[0], cy + 1.55, spot.pos[1]);
    group.add(beacon);

    colliders.push({
      minX: spot.pos[0] - 0.8,
      maxX: spot.pos[0] + 0.8,
      minY: cy,
      maxY: cy + 1.0,
      minZ: spot.pos[1] - 0.55,
      maxZ: spot.pos[1] + 0.55,
      mesh: base
    });

    containers.push({
      id: `crate_${idx}`,
      label: spot.label,
      position: new THREE.Vector3(spot.pos[0], cy + 0.5, spot.pos[1]),
      opened: false,
      lidMesh: lid,
      beaconMesh: beacon,
      items: rollCrateLoot(spot.tier, idx, weather)
    });
  });

  // 10b. Phase 2 Environmental Storytelling: Warming Shelter Braziers, Strung Power Lines & Abandoned Rover!
  const brazierSpots: Array<[number, number]> = [
    [-29, -11],
    [26, -18]
  ];
  brazierSpots.forEach(([bx, bz]) => {
    const by = sampleDamTerrainHeight(bx, bz);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.95, 10), mats.rustSteel);
    drum.position.set(bx, by + 0.48, bz);
    drum.castShadow = true;
    group.add(drum);
    const embers = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.14, 10),
      new THREE.MeshBasicMaterial({ color: '#ff6a18' })
    );
    embers.position.set(bx, by + 0.94, bz);
    group.add(embers);
    const bLight = new THREE.PointLight('#ff7b24', weather === 'cold_snap' ? 22 : 13, 18);
    bLight.position.set(bx, by + 1.55, bz);
    group.add(bLight);
    brazierLights.push(bLight);
  });

  // Sagging Concrete Utility Poles & Overhead Power Cables along Dam Approach Road
  const poleCoords: Array<[number, number]> = [
    [-9.5, 42],
    [-9.5, 22],
    [-9.5, -2],
    [-9.5, -28],
    [9.5, 34],
    [9.5, 2]
  ];
  const cableMat = new THREE.MeshBasicMaterial({ color: '#1b1f24' });
  poleCoords.forEach(([px, pz]) => {
    const py = sampleDamTerrainHeight(px, pz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 9.4, 8), mats.concrete);
    pole.position.set(px, py + 4.7, pz);
    pole.castShadow = true;
    group.add(pole);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.18), mats.arcDarkFrame);
    crossBar.position.set(px, py + 8.8, pz);
    group.add(crossBar);
  });
  const cablePairs: Array<[[number, number], [number, number]]> = [
    [[-9.5, 42], [-9.5, 22]],
    [[-9.5, 22], [-9.5, -2]],
    [[-9.5, -2], [-9.5, -28]],
    [[9.5, 34], [9.5, 2]],
    [[-9.5, -2], [9.5, 2]]
  ];
  cablePairs.forEach(([a, b]) => {
    const ya = sampleDamTerrainHeight(a[0], a[1]) + 8.8;
    const yb = sampleDamTerrainHeight(b[0], b[1]) + 8.8;
    const mid = new THREE.Vector3((a[0] + b[0]) * 0.5, Math.min(ya, yb) - 1.35, (a[1] + b[1]) * 0.5);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(a[0], ya, a[1]), mid, new THREE.Vector3(b[0], yb, b[1])]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.045, 5, false), cableMat);
    group.add(tube);
  });

  // Abandoned Rusted Retro-Futurist Utility Rover along the Highway (tactical cover + environmental storytelling!)
  const roverX = -5.4;
  const roverZ = 21;
  const roverY = sampleDamTerrainHeight(roverX, roverZ);
  const roverGroup = new THREE.Group();
  roverGroup.position.set(roverX, roverY, roverZ);
  roverGroup.rotation.y = 0.28;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 5.2), mats.rustSteel);
  chassis.position.y = 0.9;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  roverGroup.add(chassis);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.0, 2.05), mats.terracotta);
  cab.position.set(0, 1.75, -0.95);
  cab.castShadow = true;
  roverGroup.add(cab);
  const windShield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.14), mats.solarGlass);
  windShield.position.set(0, 1.78, -1.96);
  windShield.rotation.x = 0.22;
  roverGroup.add(windShield);
  [[-1.15, -1.6], [1.15, -1.6], [-1.15, 1.6], [1.15, 1.6]].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.38, 12), mats.arcDarkFrame);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.55, wz);
    roverGroup.add(wheel);
  });
  group.add(roverGroup);
  colliders.push({
    minX: roverX - 1.5,
    maxX: roverX + 1.5,
    minY: roverY,
    maxY: roverY + 2.4,
    minZ: roverZ - 2.7,
    maxZ: roverZ + 2.7,
    mesh: chassis
  });
  obstacleMeshes.push(chassis, cab);

  // 11. Two HDR-Blooming Ascender Extraction Pads (ALPHA NW & BRAVO NE)
  const extractDefs: Array<{ id: string; name: string; pos: [number, number] }> = [
    { id: 'ext_nw', name: 'Ascender Tube ALPHA (NW)', pos: [-46, -54] },
    { id: 'ext_ne', name: 'Ascender Tube BRAVO (NE)', pos: [46, -54] }
  ];

  extractDefs.forEach((def) => {
    const ey = sampleDamTerrainHeight(def.pos[0], def.pos[1]);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.35, 8.6), mats.extractPad);
    pad.position.set(def.pos[0], ey + 0.15, def.pos[1]);
    pad.receiveShadow = true;
    group.add(pad);

    // Industrial Ascender Pylon Frame
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 6.8, 8), mats.arcDarkFrame);
    tower.position.set(def.pos[0] + 3.6, ey + 3.4, def.pos[1] - 3.6);
    group.add(tower);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ff7b29' })
    );
    bulb.position.set(def.pos[0] + 3.6, ey + 6.9, def.pos[1] - 3.6);
    group.add(bulb);

    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ff7b29',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 68, 18, 1, true), beamMat);
    beamMesh.position.set(def.pos[0], ey + 34, def.pos[1]);
    group.add(beamMesh);

    const beaconLight = new THREE.PointLight('#ff7b29', 18, 28);
    beaconLight.position.set(def.pos[0], ey + 4.8, def.pos[1]);
    group.add(beaconLight);

    extractions.push({
      id: def.id,
      name: def.name,
      position: new THREE.Vector3(def.pos[0], ey, def.pos[1]),
      radius: 4.8,
      beamMesh,
      beaconLight
    });
  });

  // 12. Floating Golden Mediterranean Pollen / Dust Motes + Dynamic Storm/Snow Volume!
  const dustCount = 260;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 145;
    dustPos[i * 3 + 1] = 1.2 + Math.random() * 14;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 145;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: weather === 'cold_snap' ? '#e8f5ff' : weather === 'hurricane' ? '#95a5b5' : '#ffe3bd',
    size: 0.22,
    transparent: true,
    opacity: 0.62
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  let weatherPoints: THREE.Points | null = null;
  if (weather !== 'clear') {
    const wCount = 780;
    const wGeo = new THREE.BufferGeometry();
    const wPos = new Float32Array(wCount * 3);
    for (let i = 0; i < wCount; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 130;
      wPos[i * 3 + 1] = Math.random() * 28;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 130;
    }
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    const wMat = new THREE.PointsMaterial({
      color: weather === 'cold_snap' ? '#f0f8ff' : '#cbd5e1',
      size: weather === 'cold_snap' ? 0.34 : 0.26,
      transparent: true,
      opacity: weather === 'cold_snap' ? 0.85 : 0.68
    });
    weatherPoints = new THREE.Points(wGeo, wMat);
    group.add(weatherPoints);
  }

  return {
    group,
    weather,
    colliders,
    obstacleMeshes,
    containers,
    extractions,
    shelterZones,
    brazierLights,
    dustPoints,
    weatherPoints,
    smokePuffs,
    dropPodStrobe,
    skyUniforms,
    grassUniforms,
    getHeightAt: sampleDamTerrainHeight,
    bounds,
    spawnPoints: {
      player: new THREE.Vector3(0, sampleDamTerrainHeight(0, 56), 56),
      wasps: [
        new THREE.Vector3(-24, 6.8, -14),
        new THREE.Vector3(26, 7.4, -18),
        new THREE.Vector3(4, 7.0, -42)
      ],
      ticks: [
        new THREE.Vector3(-12, sampleDamTerrainHeight(-12, 22), 22),
        new THREE.Vector3(15, sampleDamTerrainHeight(15, 18), 18),
        new THREE.Vector3(-28, sampleDamTerrainHeight(-28, 4), 4),
        new THREE.Vector3(22, sampleDamTerrainHeight(22, -4), -4)
      ],
      fireflies: [
        new THREE.Vector3(-32, 7.2, -32),
        new THREE.Vector3(34, 6.8, -6)
      ],
      comets: [
        new THREE.Vector3(-16, sampleDamTerrainHeight(-16, -24), -24),
        new THREE.Vector3(18, sampleDamTerrainHeight(18, 6), 6)
      ],
      leaper: new THREE.Vector3(14, sampleDamTerrainHeight(14, -36), -36),
      bastion: new THREE.Vector3(-8, sampleDamTerrainHeight(-8, -50), -50),
      rivals: [
        new THREE.Vector3(-34, sampleDamTerrainHeight(-34, -28), -28),
        new THREE.Vector3(34, sampleDamTerrainHeight(34, 4), 4),
        new THREE.Vector3(-18, sampleDamTerrainHeight(-18, 34), 34)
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
