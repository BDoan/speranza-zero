import * as THREE from 'three';
import { WeaponBuild } from '../types/game';

export interface ProceduralWeaponRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  ejectPoint: THREE.Object3D;
  flashMesh: THREE.Mesh;
  barrelMat: THREE.MeshStandardMaterial;
}

export function buildProceduralWeapon(build: WeaponBuild): ProceduralWeaponRig {
  const root = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({
    color: '#2a3038',
    roughness: 0.34,
    metalness: 0.84,
    envMapIntensity: 1.45
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: '#262b33',
    roughness: 0.32,
    metalness: 0.86,
    emissive: new THREE.Color('#ff4d1a'),
    emissiveIntensity: 0,
    envMapIntensity: 1.45
  });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: '#191d22', roughness: 0.68, metalness: 0.25 });
  const accentWoodOrTan = new THREE.MeshStandardMaterial({
    color:
      build.platform === 'carbine74'
        ? '#7f5133'
        : build.platform === 'ferro308'
          ? '#94856a'
          : build.platform === 'kestrel12'
            ? '#4c5e45'
            : '#3d4754',
    roughness: 0.62,
    metalness: 0.14
  });
  const opticGlass = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#22c55e',
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.68
  });

  // Receiver
  const recLen = build.platform === 'ferro308' ? 0.48 : build.platform === 'vesper9' ? 0.3 : build.platform === 'kestrel12' ? 0.44 : 0.4;
  const recHeight = build.platform === 'vesper9' ? 0.085 : build.platform === 'kestrel12' ? 0.115 : 0.095;
  const recWidth = build.platform === 'kestrel12' ? 0.084 : 0.065;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(recWidth, recHeight, recLen), gunmetal);
  receiver.position.set(0, 0, 0);
  root.add(receiver);

  // Side charging handle & ejection dust-cover accent
  const chargingHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.048, 6), gunmetal);
  chargingHandle.rotation.z = Math.PI / 2;
  chargingHandle.position.set(recWidth * 0.68, 0.018, -recLen * 0.12);
  root.add(chargingHandle);

  const ejectPort = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.026, 0.082), darkPolymer);
  ejectPort.position.set(recWidth * 0.5 + 0.002, 0.015, -recLen * 0.05);
  root.add(ejectPort);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(recWidth * 0.65, 0.02, -recLen * 0.05);
  root.add(ejectPoint);

  // Handguard + Vent Ribs
  const hgLen = build.platform === 'vesper9' ? 0.16 : build.platform === 'kestrel12' ? 0.32 : 0.28;
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(recWidth + 0.006, 0.078, hgLen), accentWoodOrTan);
  handguard.position.set(0, -0.005, -(recLen * 0.5 + hgLen * 0.45));
  root.add(handguard);

  const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.036), gunmetal);
  gasBlock.position.set(0, 0.022, -(recLen * 0.5 + hgLen * 0.94));
  root.add(gasBlock);

  // Stock + Rubber Buttpad
  const stockLen = build.platform === 'vesper9' ? 0.2 : 0.28;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.1, stockLen), accentWoodOrTan);
  stock.position.set(0, -0.025, recLen * 0.5 + stockLen * 0.48);
  root.add(stock);

  const buttpad = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.108, 0.022), darkPolymer);
  buttpad.position.set(0, -0.025, recLen * 0.5 + stockLen + 0.004);
  root.add(buttpad);

  // Grip & Trigger Guard
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.055), darkPolymer);
  grip.position.set(0, -0.1, recLen * 0.24);
  grip.rotation.x = 0.26;
  root.add(grip);

  const trigGuard = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.036, 0.068), darkPolymer);
  trigGuard.position.set(0, -0.064, recLen * 0.08);
  root.add(trigGuard);

  // Barrel length from Gunsmith build (with dynamic heat-glow material!)
  const barrelLen = build.barrel === 'compact' ? 0.16 : build.barrel === 'precision' ? 0.44 : 0.28;
  const barrelStartZ = -(recLen * 0.5 + hgLen * 0.85);
  const barrelRadius = build.platform === 'kestrel12' ? 0.022 : 0.015;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius + 0.002, barrelLen, 10),
    barrelMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.015, barrelStartZ - barrelLen * 0.5);
  root.add(barrel);

  // Under-barrel gas/shell tube for Kestrel-12 tactical shotgun
  if (build.platform === 'kestrel12') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, barrelLen * 0.88, 10), darkPolymer);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.024, barrelStartZ - barrelLen * 0.44);
    root.add(tube);
  }

  // Muzzle Attachment
  let muzzleEndZ = barrelStartZ - barrelLen;
  if (build.muzzle === 'suppressor') {
    const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 14), barrelMat);
    sup.rotation.x = Math.PI / 2;
    sup.position.set(0, 0.012, muzzleEndZ - 0.11);
    root.add(sup);
    muzzleEndZ -= 0.23;
  } else if (build.muzzle === 'comp') {
    const comp = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.09), gunmetal);
    comp.position.set(0, 0.012, muzzleEndZ - 0.04);
    root.add(comp);
    muzzleEndZ -= 0.09;
  } else {
    const fh = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.015, 0.06, 8), gunmetal);
    fh.rotation.x = Math.PI / 2;
    fh.position.set(0, 0.012, muzzleEndZ - 0.028);
    root.add(fh);
    muzzleEndZ -= 0.06;
  }

  // Magazine
  const magZ = -recLen * 0.12;
  if (build.mag === 'drum45') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 16), darkPolymer);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -0.115, magZ);
    root.add(drum);
  } else {
    const magH = build.mag === 'mag20' ? 0.14 : 0.22;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, magH, 0.07), darkPolymer);
    mag.position.set(0, -0.05 - magH * 0.45, magZ);
    mag.rotation.x = -0.14;
    root.add(mag);
  }

  // Picatinny Rail & Optic
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, recLen * 0.72), darkPolymer);
  rail.position.set(0, recHeight * 0.5 + 0.006, 0);
  root.add(rail);

  if (build.optic === 'iron') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.038, 0.014), gunmetal);
    post.position.set(0, recHeight * 0.5 + 0.025, barrelStartZ - 0.04);
    root.add(post);
  } else if (build.optic === 'holo') {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.078), darkPolymer);
    housing.position.set(0, recHeight * 0.5 + 0.036, 0.02);
    root.add(housing);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.03), opticGlass);
    lens.position.set(0, recHeight * 0.5 + 0.038, 0.06);
    root.add(lens);
  } else if (build.optic === 'scope4x') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 14), darkPolymer);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, recHeight * 0.5 + 0.044, -0.02);
    root.add(tube);
    const frontLens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), opticGlass);
    frontLens.position.set(0, recHeight * 0.5 + 0.044, -0.142);
    frontLens.rotation.y = Math.PI;
    root.add(frontLens);
  }

  // Muzzle point & procedural flash
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.012, muzzleEndZ - 0.02);
  root.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    color: build.ammo === 'emp_ion' ? 0x38bdf8 : 0xffb347,
    transparent: true,
    opacity: 0.92
  });
  const flashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(build.muzzle === 'suppressor' ? 0.038 : 0.095, 0), flashMat);
  flashMesh.visible = false;
  muzzlePoint.add(flashMesh);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { root, muzzlePoint, ejectPoint, flashMesh, barrelMat };
}
