import * as THREE from 'three';
import { WeaponBuild } from '../types/game';

export interface ProceduralWeaponRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  flashMesh: THREE.Mesh;
}

export function buildProceduralWeapon(build: WeaponBuild): ProceduralWeaponRig {
  const root = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({ color: '#2a2f36', roughness: 0.42, metalness: 0.78 });
  const darkPolymer = new THREE.MeshStandardMaterial({ color: '#1a1d21', roughness: 0.72, metalness: 0.22 });
  const accentWoodOrTan = new THREE.MeshStandardMaterial({
    color:
      build.platform === 'carbine74'
        ? '#7b4f32'
        : build.platform === 'ferro308'
          ? '#8c7e65'
          : build.platform === 'kestrel12'
            ? '#4a5a44'
            : '#3a424d',
    roughness: 0.65,
    metalness: 0.12
  });
  const opticGlass = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#22c55e',
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.65
  });

  // Receiver
  const recLen = build.platform === 'ferro308' ? 0.48 : build.platform === 'vesper9' ? 0.3 : build.platform === 'kestrel12' ? 0.44 : 0.4;
  const recHeight = build.platform === 'vesper9' ? 0.085 : build.platform === 'kestrel12' ? 0.115 : 0.095;
  const recWidth = build.platform === 'kestrel12' ? 0.084 : 0.065;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(recWidth, recHeight, recLen), gunmetal);
  receiver.position.set(0, 0, 0);
  root.add(receiver);

  // Handguard
  const hgLen = build.platform === 'vesper9' ? 0.16 : build.platform === 'kestrel12' ? 0.32 : 0.28;
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(recWidth + 0.005, 0.078, hgLen), accentWoodOrTan);
  handguard.position.set(0, -0.005, -(recLen * 0.5 + hgLen * 0.45));
  root.add(handguard);

  // Stock
  const stockLen = build.platform === 'vesper9' ? 0.2 : 0.28;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.1, stockLen), accentWoodOrTan);
  stock.position.set(0, -0.025, recLen * 0.5 + stockLen * 0.48);
  root.add(stock);

  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.13, 0.055), darkPolymer);
  grip.position.set(0, -0.1, recLen * 0.24);
  grip.rotation.x = 0.26;
  root.add(grip);

  // Barrel length from Gunsmith build
  const barrelLen = build.barrel === 'compact' ? 0.16 : build.barrel === 'precision' ? 0.44 : 0.28;
  const barrelStartZ = -(recLen * 0.5 + hgLen * 0.85);
  const barrelRadius = build.platform === 'kestrel12' ? 0.022 : 0.015;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius + 0.002, barrelLen, 10),
    gunmetal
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
    const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 12), darkPolymer);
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
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 14), darkPolymer);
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

  // Optic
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
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 12), darkPolymer);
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
    opacity: 0.9
  });
  const flashMesh = new THREE.Mesh(new THREE.OctahedronGeometry(build.muzzle === 'suppressor' ? 0.035 : 0.085, 0), flashMat);
  flashMesh.visible = false;
  muzzlePoint.add(flashMesh);

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { root, muzzlePoint, flashMesh };
}
