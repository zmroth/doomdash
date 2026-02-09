import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import type { SeededRandom } from '../utils/random.ts';

export interface BuildingData {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  mesh: THREE.Group;
}

// Shared window texture - created once, cloned per building for different repeats
let baseWindowTexture: THREE.CanvasTexture | null = null;
const clonedTextures: THREE.CanvasTexture[] = [];

function getBaseWindowTexture(): THREE.CanvasTexture {
  if (baseWindowTexture) return baseWindowTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  // Building wall color - dark blue-gray
  ctx.fillStyle = '#2a2a3e';
  ctx.fillRect(0, 0, 64, 64);

  // Window grid: 8 columns x 8 rows, each cell is 8x8 pixels
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const lit = Math.random() < 0.3; // 30% of windows are lit
      if (lit) {
        // Warm interior light - varies between pale yellow and warm orange
        const warmth = 0.6 + Math.random() * 0.4;
        const r = Math.floor(255 * warmth);
        const g = Math.floor(200 * warmth);
        const b = Math.floor(80 * warmth);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      } else {
        // Dark unlit window
        ctx.fillStyle = '#0e0e1e';
      }
      // Window: 4x5 px centered in 8x8 cell
      ctx.fillRect(col * 8 + 2, row * 8 + 1, 4, 5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  baseWindowTexture = tex;
  return tex;
}

// Wall color palette for variety
const WALL_COLORS = [
  0x2a2a3e, // classic dark blue-gray
  0x2e2233, // dark purple
  0x1e2e2e, // dark teal
  0x332a22, // dark brown/rust
  0x222233, // navy
  0x2a332a, // dark green
];

export function createBuilding(
  x: number,
  z: number,
  cellSize: number,
  rng: SeededRandom,
  scene: THREE.Scene
): BuildingData {
  const margin = 6;
  const width = cellSize - margin * 2 - rng.range(0, 4);
  const depth = cellSize - margin * 2 - rng.range(0, 4);
  const height = rng.range(20, 120);

  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Pick building style based on height
  const buildingType = rng.int(0, 4);

  // Base window texture
  const baseTex = getBaseWindowTexture();
  const wallColor = WALL_COLORS[rng.int(0, WALL_COLORS.length - 1)];

  switch (buildingType) {
    case 0: {
      // Standard rectangular tower
      buildRectTower(group, width, depth, height, baseTex, wallColor);
      break;
    }
    case 1: {
      // Stepped building - narrower top section
      const stepHeight = height * 0.6;
      const topHeight = height - stepHeight;
      const topScale = 0.65 + rng.range(0, 0.15);

      buildRectTower(group, width, depth, stepHeight, baseTex, wallColor);
      // Upper section
      const topW = width * topScale;
      const topD = depth * topScale;
      addWindowedBox(group, 0, stepHeight + topHeight / 2, 0, topW, topHeight, topD, baseTex, wallColor);
      break;
    }
    case 2: {
      // L-shaped building
      const mainH = height;
      const wingW = width * 0.5;
      const wingD = depth * 0.6;
      const wingH = height * (0.5 + rng.range(0, 0.3));

      buildRectTower(group, width, depth * 0.5, mainH, baseTex, wallColor);
      addWindowedBox(group, (width - wingW) / 2, wingH / 2, depth * 0.15, wingW, wingH, wingD, baseTex, wallColor);
      break;
    }
    case 3: {
      // Wide short building with rooftop features
      const h = Math.min(height, 40);
      buildRectTower(group, width, depth, h, baseTex, wallColor);

      // Rooftop features
      addRooftopDetails(group, width, depth, h, rng);
      break;
    }
    default: {
      // Twin towers connected at base
      const towerW = width * 0.4;
      const gap = width * 0.2;
      const baseH = height * 0.3;
      const towerH = height;

      // Connecting base
      addWindowedBox(group, 0, baseH / 2, 0, width, baseH, depth, baseTex, wallColor);
      // Left tower
      addWindowedBox(group, -(towerW / 2 + gap / 2), towerH / 2, 0, towerW, towerH, depth * 0.8, baseTex, wallColor);
      // Right tower
      addWindowedBox(group, (towerW / 2 + gap / 2), towerH / 2, 0, towerW, towerH, depth * 0.8, baseTex, wallColor);
      break;
    }
  }

  scene.add(group);
  return { x, z, width, depth, height, mesh: group };
}

function buildRectTower(
  group: THREE.Group,
  width: number,
  depth: number,
  height: number,
  baseTex: THREE.CanvasTexture,
  wallColor: number
): void {
  addWindowedBox(group, 0, height / 2, 0, width, height, depth, baseTex, wallColor);
}

function addWindowedBox(
  group: THREE.Group,
  x: number, y: number, z: number,
  width: number, height: number, depth: number,
  baseTex: THREE.CanvasTexture,
  wallColor: number
): void {
  const geo = new THREE.BoxGeometry(width, height, depth);

  const diffuseTex = baseTex.clone();
  diffuseTex.repeat.set(width / 5, height / 4);
  diffuseTex.needsUpdate = true;
  clonedTextures.push(diffuseTex);

  const emissiveTex = baseTex.clone();
  emissiveTex.repeat.set(width / 5, height / 4);
  emissiveTex.needsUpdate = true;
  clonedTextures.push(emissiveTex);

  const mat = new THREE.MeshLambertMaterial({
    map: diffuseTex,
    emissive: 0xffffff,
    emissiveMap: emissiveTex,
    emissiveIntensity: 0.8,
    flatShading: true,
    color: wallColor,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  group.add(mesh);
}

function addRooftopDetails(
  group: THREE.Group,
  buildingW: number,
  buildingD: number,
  buildingH: number,
  rng: SeededRandom
): void {
  const detailCount = rng.int(1, 3);

  for (let i = 0; i < detailCount; i++) {
    const detailType = rng.int(0, 3);
    const offsetX = (rng.range(0, 1) - 0.5) * buildingW * 0.5;
    const offsetZ = (rng.range(0, 1) - 0.5) * buildingD * 0.5;

    switch (detailType) {
      case 0: {
        // Water tank (cylinder)
        const tankGeo = new THREE.CylinderGeometry(1.5, 1.5, 3, 6);
        const tankMat = createPS1Material(0x555566, 0.02);
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.set(offsetX, buildingH + 1.5, offsetZ);
        group.add(tank);
        break;
      }
      case 1: {
        // AC unit (box)
        const acGeo = new THREE.BoxGeometry(2.5, 1.5, 2.5);
        const acMat = createPS1Material(0x667777, 0.02);
        const ac = new THREE.Mesh(acGeo, acMat);
        ac.position.set(offsetX, buildingH + 0.75, offsetZ);
        group.add(ac);
        break;
      }
      case 2: {
        // Antenna mast
        const mastGeo = new THREE.CylinderGeometry(0.1, 0.1, 8, 4);
        const mastMat = createPS1Material(0x888888, 0.05);
        const mast = new THREE.Mesh(mastGeo, mastMat);
        mast.position.set(offsetX, buildingH + 4, offsetZ);
        group.add(mast);

        // Red warning light
        const lightGeo = new THREE.SphereGeometry(0.3, 4, 4);
        const lightMat = createPS1Material(0xff0000, 2.0);
        const light = new THREE.Mesh(lightGeo, lightMat);
        light.position.set(offsetX, buildingH + 8, offsetZ);
        group.add(light);
        break;
      }
      default: {
        // Satellite dish
        const dishGeo = new THREE.ConeGeometry(1.2, 0.8, 6);
        const dishMat = createPS1Material(0xaaaaaa, 0.03);
        const dish = new THREE.Mesh(dishGeo, dishMat);
        dish.position.set(offsetX, buildingH + 0.5, offsetZ);
        dish.rotation.x = -0.3;
        group.add(dish);
        break;
      }
    }
  }
}

export function disposeBuildingTextures(): void {
  for (const tex of clonedTextures) {
    tex.dispose();
  }
  clonedTextures.length = 0;
}
