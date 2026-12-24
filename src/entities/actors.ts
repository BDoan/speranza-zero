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
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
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
  // Breakable parts & faction diplomacy
  rotorsIntact?: [boolean, boolean];
  rotorMeshes?: [THREE.Mesh, THREE.Mesh];
  legsIntact?: boolean[];
  legGroups?: THREE.Group[];
  scanCone?: THREE.Mesh;
  friendly?: boolean; // Rival Raider truce or Ceasefire mode!
  shieldRing?: THREE.Mesh;
  statusLight?: THREE.Mesh;
  creditBounty: number;
}

function tagHitMesh(obj: THREE.Object3D, meta: HitMetadata, collector: THREE.Object3D[]): void {
  obj.userData.hitMeta = meta;
  collector.push(obj);
}

export function createPlayerAvatar(weaponBuild: WeaponBuild): PlayerAvatarRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({ color: '#42524a', roughness: 0.82 });
  const armorMat = new THREE.MeshStandardMaterial({ color: '#24292f', roughness: 0.55, metalness: 0.35 });
  const ponchoMat = new THREE.MeshStandardMaterial({ color: '#b5562c', roughness: 0.85 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7, roughness: 0.2 });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.22, 0.78, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.15, 0.39, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.15, 0.39, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // Torso & Tactical Plate Carrier
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.3), jacketMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.34), armorMat);
  plate.position.set(0, 1.12, 0);
  bodyPivot.add(plate);

  // Retro-futurist Shoulder Poncho Cape Strip (ARC Raiders silhouette!)
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.36), ponchoMat);
  shoulder.position.set(0, 1.35, 0.02);
  bodyPivot.add(shoulder);

  // Backpack & Shield Capacitor Ring
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), armorMat);
  pack.position.set(0, 1.12, 0.24);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const shieldRingMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  const shieldRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.024, 8, 16), shieldRingMat);
  shieldRing.position.set(0, 1.24, 0.36);
  bodyPivot.add(shieldRing);

  // Helmet & Visor
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.32), armorMat);
  helmet.position.set(0, 1.58, 0);
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), visorMat);
  visor.position.set(0, 1.58, -0.15);
  bodyPivot.add(visor);

  // Weapon Mount (right shoulder / hands)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.28, 1.18, -0.25);
  bodyPivot.add(weaponMount);

  const weaponRig = buildProceduralWeapon(weaponBuild);
  weaponMount.add(weaponRig.root);

  return { root, bodyPivot, weaponMount, weaponRig, shieldRing, leftLeg, rightLeg };
}

export function spawnTickActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mats.arcCeramic);
  body.scale.set(1.15, 0.72, 1.25);
  body.position.y = 0.48;
  body.castShadow = true;
  root.add(body);
  tagHitMesh(body, { entityId: id, kind: 'tick', hitZone: 'chassis' }, hitMeshes);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  eye.position.set(0, 0.5, -0.45);
  root.add(eye);
  tagHitMesh(eye, { entityId: id, kind: 'tick', hitZone: 'core' }, hitMeshes);

  const legGroups: THREE.Group[] = [];
  const legAngles = [0.6, 2.5, -0.6, -2.5];
  legAngles.forEach((ang, idx) => {
    const lg = new THREE.Group();
    lg.position.set(Math.sin(ang) * 0.32, 0.45, Math.cos(ang) * 0.32);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.08), mats.arcDarkFrame);
    strut.position.set(Math.sin(ang) * 0.2, -0.22, Math.cos(ang) * 0.2);
    strut.rotation.z = Math.sin(ang) * 0.5;
    lg.add(strut);
    root.add(lg);
    legGroups.push(lg);
    tagHitMesh(strut, { entityId: id, kind: 'tick', hitZone: 'leg', partIndex: idx }, hitMeshes);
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

export function spawnWaspActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.52, 0.44, 10), mats.arcCeramic);
  hull.castShadow = true;
  root.add(hull);
  tagHitMesh(hull, { entityId: id, kind: 'wasp', hitZone: 'chassis' }, hitMeshes);

  const coreEye = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#f97316' })
  );
  coreEye.position.set(0, -0.04, -0.62);
  root.add(coreEye);
  tagHitMesh(coreEye, { entityId: id, kind: 'wasp', hitZone: 'core' }, hitMeshes);

  // Two Independently Shootable Rotors!
  const makeRotor = (side: -1 | 1, idx: number): THREE.Mesh => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.14), mats.arcDarkFrame);
    arm.position.set(side * 0.72, 0.12, 0);
    root.add(arm);

    const pod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.4, transparent: true, opacity: 0.85 })
    );
    pod.position.set(side * 1.15, 0.18, 0);
    root.add(pod);
    tagHitMesh(pod, { entityId: id, kind: 'wasp', hitZone: 'rotor', partIndex: idx }, hitMeshes);
    return pod;
  };

  const r0 = makeRotor(-1, 0);
  const r1 = makeRotor(1, 1);

  // Volumetric Red Scanner Cone
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 8.5, 14, 1, true), coneMat);
  scanCone.position.set(0, -3.9, -2.5);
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

export function spawnLeaperActor(id: string, pos: THREE.Vector3, mats: ProceduralMaterials): EnemyActor {
  const root = new THREE.Group();
  root.position.copy(pos);
  const hitMeshes: THREE.Object3D[] = [];

  // Towering Quadruped Ceramic Chassis
  const torso = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 2.7), mats.arcCeramic);
  torso.position.set(0, 2.65, 0);
  torso.castShadow = true;
  root.add(torso);
  tagHitMesh(torso, { entityId: id, kind: 'leaper', hitZone: 'chassis' }, hitMeshes);

  const armoredBrow = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.9, 0.7), mats.arcDarkFrame);
  armoredBrow.position.set(0, 2.8, -1.42);
  root.add(armoredBrow);
  tagHitMesh(armoredBrow, { entityId: id, kind: 'leaper', hitZone: 'chassis' }, hitMeshes);

  // Glowing Front Optical Sensor
  const optic = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.24, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ef4444' })
  );
  optic.position.set(0, 2.82, -1.78);
  root.add(optic);

  // Exposed Glowing Rear Power Core (2.5x Critical Weakpoint!)
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#f97316', emissiveIntensity: 1.3, roughness: 0.2 })
  );
  core.position.set(0, 2.75, 1.48);
  root.add(core);
  tagHitMesh(core, { entityId: id, kind: 'leaper', hitZone: 'core' }, hitMeshes);

  // 4 Articulated IK-Style Legs (Breakable!)
  const legGroups: THREE.Group[] = [];
  const offsets: Array<[number, number]> = [
    [-1.25, -1.0],
    [1.25, -1.0],
    [-1.25, 1.0],
    [1.25, 1.0]
  ];
  offsets.forEach(([ox, oz], idx) => {
    const lg = new THREE.Group();
    lg.position.set(ox, 2.4, oz);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.45, 0.36), mats.arcCeramic);
    upper.position.set(Math.sign(ox) * 0.38, -0.5, 0);
    upper.rotation.z = Math.sign(ox) * -0.45;
    upper.castShadow = true;
    lg.add(upper);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.65, 0.28), mats.arcDarkFrame);
    lower.position.set(Math.sign(ox) * 0.62, -1.65, 0);
    lower.rotation.z = Math.sign(ox) * 0.14;
    lower.castShadow = true;
    lg.add(lower);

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
    color: friendly ? '#4b6b52' : '#5e4338',
    roughness: 0.78
  });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#1f242a', roughness: 0.5, metalness: 0.35 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.92, 0.34), suitMat);
  body.position.set(0, 1.0, 0);
  body.castShadow = true;
  root.add(body);
  tagHitMesh(body, { entityId: id, kind: 'rival', hitZone: 'body' }, hitMeshes);

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.65, 0.28), plateMat);
  legs.position.set(0, 0.34, 0);
  legs.castShadow = true;
  root.add(legs);
  tagHitMesh(legs, { entityId: id, kind: 'rival', hitZone: 'leg' }, hitMeshes);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), plateMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  root.add(head);
  tagHitMesh(head, { entityId: id, kind: 'rival', hitZone: 'head' }, hitMeshes);

  const statusLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.08, 0.08),
    new THREE.MeshBasicMaterial({ color: friendly ? '#4ade80' : '#f97316' })
  );
  statusLight.position.set(0, 1.64, -0.16);
  root.add(statusLight);

  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.025, 6, 18),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 })
  );
  shieldRing.rotation.x = Math.PI / 2;
  shieldRing.position.set(0, 1.08, 0);
  root.add(shieldRing);

  // Rifle silhouette
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.65), plateMat);
  gun.position.set(0.32, 1.15, -0.32);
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
