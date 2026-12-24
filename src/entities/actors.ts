import * as THREE from 'three';
import { ProceduralMaterials } from '../engine/textures';
import { buildProceduralWeapon, ProceduralWeaponRig } from './weapons3d';
import { WeaponBuild } from '../types/game';

export type EnemyKind = 'tick' | 'wasp' | 'leaper' | 'rival';

export interface HitMetadata {
  entityId: string;
  kind: EnemyKind;
  hitZone: 'chassis' | 'rotor' | 'leg' | 'core' | 'head' | 'body';
  partIndex?: number;
}

export interface PlayerAvatarRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  weaponMount: THREE.Group;
  weaponRig: ProceduralWeaponRig;
  shieldRing: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  antenna: THREE.Object3D;
}

export interface EnemyActor {
  id: string;
  name: string;
  kind: EnemyKind;
  root: THREE.Group;
  hitMeshes: THREE.Object3D[];
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armorClass: number;
  alive: boolean;
  staggerTimer: number;
  fireCooldown: number;
  stateTimer: number;
  patrolAnchor: THREE.Vector3;
  rotorsIntact?: [boolean, boolean];
  rotorMeshes?: [THREE.Group, THREE.Group];
  legsIntact?: boolean[];
  legGroups?: THREE.Group[];
  scanCone?: THREE.Mesh;
  friendly?: boolean;
  shieldRing?: THREE.Mesh;
  statusLight?: THREE.Mesh;
  creditBounty: number;
}

function tagHitMesh(obj: THREE.Object3D, meta: HitMetadata, collector: THREE.Object3D[]): void {
  obj.userData.hitMeta = meta;
  collector.push(obj);
}

/**
 * Cassette-Futurist Sculpted Raider Rig (ARC Raiders layered poncho, rounded visor helmet,
 * bedroll pack, twin energy shield canisters, and flexing whip radio antenna!)
 */
export function createPlayerAvatar(weaponBuild: WeaponBuild): PlayerAvatarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({ color: '#3b4a43', roughness: 0.82 });
  const armorMat = new THREE.MeshStandardMaterial({ color: '#21262c', roughness: 0.42, metalness: 0.45 });
  const ponchoMat = new THREE.MeshStandardMaterial({ color: '#c45828', roughness: 0.86, side: THREE.DoubleSide });
  const bedrollMat = new THREE.MeshStandardMaterial({ color: '#9c8666', roughness: 0.9 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.9,
    roughness: 0.14,
    metalness: 0.75
  });

  // Sculpted Articulated Legs with Knee Guards & Boots
  const makeLeg = (xSign: -1 | 1): THREE.Group => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xSign * 0.14, 0.76, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 8), jacketMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), armorMat);
    kneePad.scale.set(1.0, 0.9, 0.75);
    kneePad.position.set(0, -0.35, -0.05);
    legGroup.add(kneePad);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.34, 8), armorMat);
    shin.position.y = -0.54;
    shin.castShadow = true;
    legGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.26), armorMat);
    boot.position.set(0, -0.71, -0.04);
    legGroup.add(boot);

    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Tapered Torso & Ballistic Plate Carrier
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 10), jacketMat);
  torso.scale.set(1.08, 1, 0.72);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const chestRig = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.3), armorMat);
  chestRig.position.set(0, 1.12, -0.02);
  bodyPivot.add(chestRig);

  // Signature ARC Raiders Layered Poncho Mantle & Shoulder Collar
  const poncho = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 0.32, 10, 1, true), ponchoMat);
  poncho.scale.set(1.05, 1, 0.8);
  poncho.position.set(0, 1.28, 0.02);
  poncho.castShadow = true;
  bodyPivot.add(poncho);

  // Tactical Field Backpack + Rolled Canvas Bedroll + Twin Shield Canisters
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.2), armorMat);
  pack.position.set(0, 1.12, 0.22);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 10), bedrollMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.4, 0.23);
  bodyPivot.add(bedroll);

  // Glowing HDR Shield Capacitor Halo + Twin Canisters
  const canisterMat = new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.3, metalness: 0.6 });
  [-0.12, 0.12].forEach((cx) => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), canisterMat);
    can.position.set(cx, 1.12, 0.34);
    bodyPivot.add(can);
  });

  const shieldRingMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 18), shieldRingMat);
  shieldRing.position.set(0, 1.15, 0.37);
  bodyPivot.add(shieldRing);

  // Flexing Radio Whip Antenna with Blinking Amber Beacon
  const antenna = new THREE.Group();
  antenna.position.set(-0.16, 1.38, 0.25);
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.65, 6), armorMat);
  whip.position.y = 0.32;
  antenna.add(whip);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), new THREE.MeshBasicMaterial({ color: '#f97316' }));
  tip.position.y = 0.66;
  antenna.add(tip);
  bodyPivot.add(antenna);

  // Rounded Aerospace Tactical Helmet + Visor + Comms Earcups
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), armorMat);
  helmet.scale.set(0.95, 1.0, 1.08);
  helmet.position.set(0, 1.58, 0);
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 10, 8, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.32, Math.PI * 0.28),
    visorMat
  );
  visor.position.set(0, 1.58, -0.02);
  visor.rotation.y = Math.PI;
  bodyPivot.add(visor);

  [-0.17, 0.17].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 8), ponchoMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(ex, 1.56, 0.01);
    bodyPivot.add(ear);
  });

  // Weapon Mount
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.29, 1.18, -0.26);
  bodyPivot.add(weaponMount);

  const weaponRig = buildProceduralWeapon(weaponBuild);
  weaponMount.add(weaponRig.root);

  return { root, bodyPivot, weaponMount, weaponRig, shieldRing, leftLeg, rightLeg, antenna };
}

/**
 * Curved Ceramic ARC TICK Crawler
 */
export function spawnTickActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), mats.arcCeramic);
  dome.scale.set(1.12, 0.85, 1.25);
  dome.position.y = 0.42;
  dome.castShadow = true;
  root.add(dome);
  tagHitMesh(dome, { entityId: id, kind: 'tick', hitZone: 'chassis' }, hitMeshes);

  const underCore = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.3, 0.22, 10), mats.arcDarkFrame);
  underCore.position.y = 0.36;
  root.add(underCore);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#ff3b30' })
  );
  eye.position.set(0, 0.48, -0.49);
  root.add(eye);
  tagHitMesh(eye, { entityId: id, kind: 'tick', hitZone: 'core' }, hitMeshes);

  const legGroups: THREE.Group[] = [];
  const legAngles = [0.65, 2.45, -0.65, -2.45];
  legAngles.forEach((ang, idx) => {
    const lg = new THREE.Group();
    lg.position.set(Math.sin(ang) * 0.32, 0.42, Math.cos(ang) * 0.32);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.34, 6), mats.arcCeramic);
    upper.position.set(Math.sin(ang) * 0.14, 0.04, Math.cos(ang) * 0.14);
    upper.rotation.z = -Math.sin(ang) * 1.1;
    lg.add(upper);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.015, 0.48, 6), mats.arcDarkFrame);
    lower.position.set(Math.sin(ang) * 0.3, -0.2, Math.cos(ang) * 0.3);
    lower.rotation.z = Math.sin(ang) * 0.28;
    lg.add(lower);

    root.add(lg);
    legGroups.push(lg);
    tagHitMesh(lower, { entityId: id, kind: 'tick', hitZone: 'leg', partIndex: idx }, hitMeshes);
  });

  return {
    id,
    name: 'ARC TICK',
    kind: 'tick',
    root,
    hitMeshes,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: Math.random() * Math.PI * 2,
    hp: 65,
    maxHp: 65,
    shield: 0,
    maxShield: 0,
    armorClass: 1,
    alive: true,
    staggerTimer: 0,
    fireCooldown: 1.2,
    stateTimer: 0,
    patrolAnchor: pos.clone(),
    legGroups,
    legsIntact: [true, true, true, true],
    creditBounty: 450
  };
}

/**
 * Curved Aerospace ARC WASP Drone with Dual Ducted-Fan Shroud Rotors & HDR Scanner Cone!
 */
export function spawnWaspActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  // LatheGeometry aerodynamic ceramic fuselage
  const pts = [
    new THREE.Vector2(0.01, -0.26),
    new THREE.Vector2(0.45, -0.22),
    new THREE.Vector2(0.78, -0.05),
    new THREE.Vector2(0.84, 0.08),
    new THREE.Vector2(0.55, 0.24),
    new THREE.Vector2(0.01, 0.28)
  ];
  const hull = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), mats.arcCeramic);
  hull.castShadow = true;
  root.add(hull);
  tagHitMesh(hull, { entityId: id, kind: 'wasp', hitZone: 'chassis' }, hitMeshes);

  const bellyTurret = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mats.arcDarkFrame);
  bellyTurret.position.set(0, -0.24, -0.15);
  root.add(bellyTurret);

  const coreEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#ff4f1f' })
  );
  coreEye.position.set(0, 0.0, -0.78);
  root.add(coreEye);
  tagHitMesh(coreEye, { entityId: id, kind: 'wasp', hitZone: 'core' }, hitMeshes);

  // Two Independently Shootable Ducted-Fan Turbine Pods!
  const makeDuctedRotor = (side: -1 | 1, idx: number): THREE.Group => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.16), mats.arcDarkFrame);
    arm.position.set(side * 0.78, 0.08, 0);
    root.add(arm);

    const podGroup = new THREE.Group();
    podGroup.position.set(side * 1.24, 0.1, 0);

    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.075, 8, 18), mats.arcCeramic);
    shroud.rotation.x = Math.PI / 2;
    podGroup.add(shroud);
    tagHitMesh(shroud, { entityId: id, kind: 'wasp', hitZone: 'rotor', partIndex: idx }, hitMeshes);

    const bladeDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.05, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 })
    );
    podGroup.add(bladeDisk);
    tagHitMesh(bladeDisk, { entityId: id, kind: 'wasp', hitZone: 'rotor', partIndex: idx }, hitMeshes);

    root.add(podGroup);
    return podGroup;
  };

  const r0 = makeDuctedRotor(-1, 0);
  const r1 = makeDuctedRotor(1, 1);

  const coneMat = new THREE.MeshBasicMaterial({
    color: '#ff3b30',
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 9.2, 16, 1, true), coneMat);
  scanCone.position.set(0, -4.1, -2.6);
  scanCone.rotation.x = 0.55;
  root.add(scanCone);

  return {
    id,
    name: 'ARC WASP',
    kind: 'wasp',
    root,
    hitMeshes,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: Math.random() * Math.PI * 2,
    hp: 145,
    maxHp: 145,
    shield: 45,
    maxShield: 45,
    armorClass: 3,
    alive: true,
    staggerTimer: 0,
    fireCooldown: 1.5,
    stateTimer: Math.random() * 5,
    patrolAnchor: pos.clone(),
    rotorsIntact: [true, true],
    rotorMeshes: [r0, r1],
    scanCone,
    creditBounty: 1200
  };
}

/**
 * Imposing Curved-Carapace ARC LEAPER Apex Quadruped with Hydraulic IK Legs & HDR Fusion Core!
 */
export function spawnLeaperActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  // Curved Layered Aerospace Carapace
  const carapace = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 12), mats.arcCeramic);
  carapace.scale.set(1.05, 0.62, 1.38);
  carapace.position.set(0, 2.75, 0);
  carapace.castShadow = true;
  root.add(carapace);
  tagHitMesh(carapace, { entityId: id, kind: 'leaper', hitZone: 'chassis' }, hitMeshes);

  const spineFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.72, 2.5), mats.arcDarkFrame);
  spineFrame.position.set(0, 2.32, 0);
  root.add(spineFrame);
  tagHitMesh(spineFrame, { entityId: id, kind: 'leaper', hitZone: 'chassis' }, hitMeshes);

  // Armored Front Brow + Dual Plasma Cannons + HDR Crimson Scanner Slit
  const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.05, 0.75, 8), mats.arcCeramic);
  brow.rotation.x = Math.PI / 2;
  brow.position.set(0, 2.72, -1.62);
  root.add(brow);
  tagHitMesh(brow, { entityId: id, kind: 'leaper', hitZone: 'chassis' }, hitMeshes);

  const optic = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.22, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ff2e2e' })
  );
  optic.position.set(0, 2.75, -2.02);
  root.add(optic);

  // Exposed Caged Rear Fusion Core (2.5x Critical Weakpoint — HDR Bloom!)
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 14, 12),
    new THREE.MeshBasicMaterial({ color: '#ff7a22' })
  );
  core.position.set(0, 2.65, 1.72);
  root.add(core);
  tagHitMesh(core, { entityId: id, kind: 'leaper', hitZone: 'core' }, hitMeshes);

  const coreCage = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.07, 6, 14), mats.arcDarkFrame);
  coreCage.position.set(0, 2.65, 1.72);
  root.add(coreCage);

  // 4 Articulated Multi-Joint Hydraulic Legs (Breakable!)
  const legGroups: THREE.Group[] = [];
  const offsets: Array<[number, number]> = [
    [-1.28, -1.05],
    [1.28, -1.05],
    [-1.28, 1.05],
    [1.28, 1.05]
  ];
  const kneeGlowMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });

  offsets.forEach(([ox, oz], idx) => {
    const s = Math.sign(ox);
    const lg = new THREE.Group();
    lg.position.set(ox, 2.38, oz);

    const hipPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 8), mats.arcDarkFrame);
    hipPiston.rotation.z = Math.PI / 2;
    lg.add(hipPiston);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.15, 6, 8), mats.arcCeramic);
    upper.position.set(s * 0.48, -0.45, 0);
    upper.rotation.z = s * -0.58;
    upper.castShadow = true;
    lg.add(upper);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), kneeGlowMat);
    knee.position.set(s * 0.88, -0.96, 0);
    lg.add(knee);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 1.65, 8), mats.arcDarkFrame);
    lower.position.set(s * 0.72, -1.7, 0);
    lower.rotation.z = s * 0.14;
    lower.castShadow = true;
    lg.add(lower);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.16, 6), mats.arcCeramic);
    foot.position.set(s * 0.58, -2.42, 0);
    lg.add(foot);

    root.add(lg);
    legGroups.push(lg);
    tagHitMesh(upper, { entityId: id, kind: 'leaper', hitZone: 'leg', partIndex: idx }, hitMeshes);
    tagHitMesh(lower, { entityId: id, kind: 'leaper', hitZone: 'leg', partIndex: idx }, hitMeshes);
  });

  return {
    id,
    name: 'ARC LEAPER [APEX]',
    kind: 'leaper',
    root,
    hitMeshes,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: 0,
    hp: 520,
    maxHp: 520,
    shield: 110,
    maxShield: 110,
    armorClass: 4,
    alive: true,
    staggerTimer: 0,
    fireCooldown: 2.0,
    stateTimer: 0,
    patrolAnchor: pos.clone(),
    legGroups,
    legsIntact: [true, true, true, true],
    creditBounty: 4800
  };
}

/**
 * Sculpted Autonomous Rival AI Raider with Layered Poncho & Glowing Shield Halo
 */
export function spawnRivalRaiderActor(
  id: string,
  name: string,
  pos: THREE.Vector3,
  friendly: boolean
): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  const suitMat = new THREE.MeshStandardMaterial({
    color: friendly ? '#466b4e' : '#633c2f',
    roughness: 0.78
  });
  const ponchoMat = new THREE.MeshStandardMaterial({
    color: friendly ? '#5f8c66' : '#a84724',
    roughness: 0.85,
    side: THREE.DoubleSide
  });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#1d2228', roughness: 0.42, metalness: 0.45 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.72, 10), suitMat);
  body.position.set(0, 1.06, 0);
  body.castShadow = true;
  root.add(body);
  tagHitMesh(body, { entityId: id, kind: 'rival', hitZone: 'body' }, hitMeshes);

  const poncho = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 0.3, 10, 1, true), ponchoMat);
  poncho.position.set(0, 1.28, 0);
  root.add(poncho);

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.72, 8), plateMat);
  legs.position.set(0, 0.36, 0);
  legs.castShadow = true;
  root.add(legs);
  tagHitMesh(legs, { entityId: id, kind: 'rival', hitZone: 'leg' }, hitMeshes);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), plateMat);
  head.position.set(0, 1.6, 0);
  head.castShadow = true;
  root.add(head);
  tagHitMesh(head, { entityId: id, kind: 'rival', hitZone: 'head' }, hitMeshes);

  const statusLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.075, 0.08),
    new THREE.MeshBasicMaterial({ color: friendly ? '#4ade80' : '#ff6b2b' })
  );
  statusLight.position.set(0, 1.61, -0.16);
  root.add(statusLight);

  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.024, 6, 20),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 })
  );
  shieldRing.rotation.x = Math.PI / 2;
  shieldRing.position.set(0, 1.08, 0);
  root.add(shieldRing);

  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.68), plateMat);
  gun.position.set(0.32, 1.15, -0.34);
  root.add(gun);

  return {
    id,
    name,
    kind: 'rival',
    root,
    hitMeshes,
    position: pos.clone(),
    velocity: new THREE.Vector3(),
    yaw: Math.random() * Math.PI * 2,
    hp: 150,
    maxHp: 150,
    shield: 75,
    maxShield: 75,
    armorClass: 3,
    alive: true,
    staggerTimer: 0,
    fireCooldown: 1.0,
    stateTimer: 0,
    patrolAnchor: pos.clone(),
    friendly,
    shieldRing,
    statusLight,
    creditBounty: 2400
  };
}
