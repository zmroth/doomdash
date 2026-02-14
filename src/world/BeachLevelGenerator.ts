import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { CELL_SIZE, ROAD_WIDTH, GRID_SIZE } from '../config.ts';
import type { Restaurant } from './Restaurant.ts';
import type { DeliveryPoint } from './DeliveryPoint.ts';
import { createStreetlight } from './Streetlight.ts';

// Beach-specific config
const BEACH_GRID_SIZE = 10;
const BEACH_CELL_SIZE = 50;
const BEACH_ROAD_WIDTH = 12;
const WATER_LINE_Z = -20; // Ocean starts here

export interface BeachObstacle {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  type: 'umbrella' | 'lifeguard' | 'rock' | 'driftwood' | 'beachball';
}

export interface BeachData {
  roads: THREE.Mesh[];
  buildings: THREE.Mesh[];
  restaurants: Restaurant[];
  deliveryPoints: DeliveryPoint[];
  streetlights: THREE.Mesh[];
  obstacles: BeachObstacle[];
  parkedCars: [];
  waterLine: number;
}

// Color palette - sandy beach, ocean blue, sunset orange
const SAND_COLOR = 0xe6c288;
const OCEAN_COLOR = 0x2e7d9e;
const FOAM_COLOR = 0xffffff;
const PALM_TRUNK = 0x8b7355;
const PALM_LEAF = 0x4a7c3a;
const BEACH_HOUSE_COLOR = 0xf5deb3;
const BOARDWALK_COLOR = 0xd2b48c;
const UMBRELLA_COLORS = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xff8c42, 0x9b5de5];

export function generateBeachLevel(scene: THREE.Scene, seed: number): BeachData {
  const roads: THREE.Mesh[] = [];
  const buildings: THREE.Mesh[] = [];
  const restaurants: Restaurant[] = [];
  const deliveryPoints: DeliveryPoint[] = [];
  const streetlights: THREE.Mesh[] = [];
  const obstacles: BeachObstacle[] = [];

  const rng = seededRandom(seed);

  // Generate grid roads (sandy streets)
  const roadMat = createPS1Material(0xd4a574); // Sandy road color

  for (let x = 0; x <= BEACH_GRID_SIZE; x++) {
    const roadGeo = new THREE.BoxGeometry(BEACH_ROAD_WIDTH, 0.2, BEACH_GRID_SIZE * BEACH_CELL_SIZE);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(x * BEACH_CELL_SIZE, 0, (BEACH_GRID_SIZE * BEACH_CELL_SIZE) / 2);
    scene.add(road);
    roads.push(road);
  }

  for (let z = 0; z <= BEACH_GRID_SIZE; z++) {
    const roadGeo = new THREE.BoxGeometry(BEACH_GRID_SIZE * BEACH_CELL_SIZE, 0.2, BEACH_ROAD_WIDTH);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set((BEACH_GRID_SIZE * BEACH_CELL_SIZE) / 2, 0, z * BEACH_CELL_SIZE);
    scene.add(road);
    roads.push(road);
  }

  // Ocean/water plane
  const waterGeo = new THREE.PlaneGeometry(BEACH_GRID_SIZE * BEACH_CELL_SIZE * 2, 300);
  const waterMat = new THREE.MeshLambertMaterial({
    color: OCEAN_COLOR,
    transparent: true,
    opacity: 0.8,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set((BEACH_GRID_SIZE * BEACH_CELL_SIZE) / 2, -0.5, WATER_LINE_Z - 100);
  scene.add(water);

  // Foam line
  const foamGeo = new THREE.PlaneGeometry(BEACH_GRID_SIZE * BEACH_CELL_SIZE * 2, 8);
  const foamMat = new THREE.MeshBasicMaterial({
    color: FOAM_COLOR,
    transparent: true,
    opacity: 0.6,
  });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set((BEACH_GRID_SIZE * BEACH_CELL_SIZE) / 2, 0.1, WATER_LINE_Z);
  scene.add(foam);

  // Generate beach houses and palm trees in cells
  for (let gx = 0; gx < BEACH_GRID_SIZE; gx++) {
    for (let gz = 0; gz < BEACH_GRID_SIZE; gz++) {
      const cx = gx * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;
      const cz = gz * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;

      // Skip if too close to water
      if (cz < WATER_LINE_Z + 30) continue;

      // Random placement within cell
      const offsetX = (rng() - 0.5) * BEACH_CELL_SIZE * 0.6;
      const offsetZ = (rng() - 0.5) * BEACH_CELL_SIZE * 0.6;
      const x = cx + offsetX;
      const z = cz + offsetZ;

      const type = rng();

      if (type < 0.15) {
        // Beach house
        createBeachHouse(scene, buildings, x, z, rng);
      } else if (type < 0.4) {
        // Palm tree cluster
        createPalmTree(scene, buildings, x, z, rng);
      } else if (type < 0.6) {
        // Beach umbrella
        createBeachUmbrella(scene, obstacles, x, z, rng);
      } else if (type < 0.7) {
        // Lifeguard tower
        createLifeguardTower(scene, buildings, x, z);
      }
    }
  }

  // Place restaurants (beach food shacks)
  const shackNames = ['Surf Shack', 'Taco Bay', 'Ice Cream Hut', 'Fish & Chips'];
  for (let i = 0; i < 4; i++) {
    const gx = Math.floor(rng() * BEACH_GRID_SIZE);
    const gz = Math.floor(rng() * (BEACH_GRID_SIZE - 2)) + 2; // Away from water
    const cx = gx * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;
    const cz = gz * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;

    const shack = createBeachShack(scene, buildings, cx, cz, i, shackNames[i]);
    restaurants.push({
      x: cx,
      z: cz,
      index: i,
      name: shackNames[i],
      color: UMBRELLA_COLORS[i],
      mesh: shack,
    });
  }

  // Place delivery points (beach houses, boardwalk shops)
  for (let i = 0; i < 8; i++) {
    const gx = Math.floor(rng() * BEACH_GRID_SIZE);
    const gz = Math.floor(rng() * (BEACH_GRID_SIZE - 3)) + 3;
    const cx = gx * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;
    const cz = gz * BEACH_CELL_SIZE + BEACH_CELL_SIZE / 2;

    deliveryPoints.push({
      x: cx,
      z: cz,
      buildingX: cx,
      buildingZ: cz,
      deliveryRadius: 6,
      deliveryPointIndex: i,
    });

    // Small delivery marker
    const markerGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    const markerMat = createPS1Material(0x00ff00, 0.3);
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.position.set(cx, 0.5, cz);
    scene.add(marker);
    buildings.push(marker);
  }

  // Add seagulls (flying above)
  createSeagulls(scene, rng);

  return {
    roads,
    buildings,
    restaurants,
    deliveryPoints,
    streetlights,
    obstacles,
    parkedCars: [],
    waterLine: WATER_LINE_Z,
  };
}

function createBeachHouse(scene: THREE.Scene, buildings: THREE.Mesh[], x: number, z: number, rng: () => number): void {
  const width = 8 + rng() * 4;
  const depth = 8 + rng() * 4;
  const height = 6 + rng() * 3;

  const houseGeo = new THREE.BoxGeometry(width, height, depth);
  const houseMat = createPS1Material(BEACH_HOUSE_COLOR);
  const house = new THREE.Mesh(houseGeo, houseMat);
  house.position.set(x, height / 2, z);
  scene.add(house);
  buildings.push(house);

  // Deck/stilts
  const stiltGeo = new THREE.BoxGeometry(0.3, 2, 0.3);
  const stiltMat = createPS1Material(0x8b7355);
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      const stilt = new THREE.Mesh(stiltGeo, stiltMat);
      stilt.position.set(x + sx * width * 0.4, 1, z + sz * depth * 0.4);
      scene.add(stilt);
      buildings.push(stilt);
    }
  }
}

function createPalmTree(scene: THREE.Scene, buildings: THREE.Mesh[], x: number, z: number, rng: () => number): void {
  // Trunk
  const trunkHeight = 8 + rng() * 4;
  const trunkGeo = new THREE.CylinderGeometry(0.4, 0.6, trunkHeight, 7);
  const trunkMat = createPS1Material(PALM_TRUNK);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.set(x, trunkHeight / 2, z);
  scene.add(trunk);
  buildings.push(trunk);

  // Palm fronds (simple cone fan)
  const frondsGeo = new THREE.ConeGeometry(3, 2, 7);
  const frondsMat = createPS1Material(PALM_LEAF);
  const fronds = new THREE.Mesh(frondsGeo, frondsMat);
  fronds.position.set(x, trunkHeight, z);
  scene.add(fronds);
  buildings.push(fronds);
}

function createBeachUmbrella(scene: THREE.Scene, obstacles: BeachObstacle[], x: number, z: number, rng: () => number): void {
  const color = UMBRELLA_COLORS[Math.floor(rng() * UMBRELLA_COLORS.length)];

  // Pole
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 3, 6);
  const poleMat = createPS1Material(0x888888);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.set(x, 1.5, z);
  scene.add(pole);

  // Umbrella top
  const umbrellaGeo = new THREE.ConeGeometry(2, 1, 8);
  const umbrellaMat = createPS1Material(color);
  const umbrella = new THREE.Mesh(umbrellaGeo, umbrellaMat);
  umbrella.position.set(x, 3, z);
  scene.add(umbrella);

  obstacles.push({
    x,
    z,
    width: 2,
    depth: 2,
    rotation: rng() * Math.PI,
    type: 'umbrella',
  });
}

function createLifeguardTower(scene: THREE.Scene, buildings: THREE.Mesh[], x: number, z: number): void {
  // Platform
  const platformGeo = new THREE.BoxGeometry(4, 0.5, 4);
  const platformMat = createPS1Material(BOARDWALK_COLOR);
  const platform = new THREE.Mesh(platformGeo, platformMat);
  platform.position.set(x, 6, z);
  scene.add(platform);
  buildings.push(platform);

  // Support posts
  const postGeo = new THREE.BoxGeometry(0.3, 6, 0.3);
  const postMat = createPS1Material(0x8b4513);
  const positions = [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]];
  for (const [px, pz] of positions) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x + px, 3, z + pz);
    scene.add(post);
    buildings.push(post);
  }

  // Canopy
  const canopyGeo = new THREE.ConeGeometry(3, 2, 4);
  const canopyMat = createPS1Material(0xff4444);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(x, 7.5, z);
  scene.add(canopy);
  buildings.push(canopy);
}

function createBeachShack(scene: THREE.Scene, buildings: THREE.Mesh[], x: number, z: number, index: number, name: string): THREE.Mesh {
  const width = 8;
  const depth = 6;
  const height = 5;

  const shackGeo = new THREE.BoxGeometry(width, height, depth);
  const shackMat = createPS1Material(UMBRELLA_COLORS[index]);
  const shack = new THREE.Mesh(shackGeo, shackMat);
  shack.position.set(x, height / 2, z);
  scene.add(shack);
  buildings.push(shack);

  // Counter window
  const windowGeo = new THREE.BoxGeometry(4, 2, 0.5);
  const windowMat = createPS1Material(0x333333);
  const window = new THREE.Mesh(windowGeo, windowMat);
  window.position.set(x, 2.5, z + depth / 2);
  scene.add(window);
  buildings.push(window);

  return shack;
}

function createSeagulls(scene: THREE.Scene, rng: () => number): void {
  const seagullGeo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    -0.3, 0, 0,
    0, 0, 0.1,
    0.3, 0, 0,
  ]);
  seagullGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));

  const seagullMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  for (let i = 0; i < 15; i++) {
    const seagull = new THREE.Mesh(seagullGeo, seagullMat);
    seagull.position.set(
      rng() * BEACH_GRID_SIZE * BEACH_CELL_SIZE,
      20 + rng() * 15,
      WATER_LINE_Z + rng() * 100
    );
    scene.add(seagull);
  }
}

// Simple seeded random generator
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
}
