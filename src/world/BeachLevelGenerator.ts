import * as THREE from 'three';
import { SeededRandom } from '../utils/random.ts';
import { GRID_SIZE, CELL_SIZE, ROAD_WIDTH, WORLD_SIZE } from '../config.ts';
import { RoadNetwork } from './Road.ts';
import { createRestaurant, type RestaurantData } from './Restaurant.ts';
import { createDeliveryPoint, type DeliveryPointData } from './DeliveryPoint.ts';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import type { SolidProp, ZoneData } from './Zone.ts';

const WATER_LINE_Z = -20;
const DELIVERY_POINT_COUNT = 8;
const PROP_SPREAD = 11; // keeps props inside their cell and off the roads

export interface BeachObstacle extends SolidProp {
  type: 'umbrella' | 'lifeguard' | 'palm';
}

export interface BeachHouseData {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  mesh: THREE.Group;
}

export interface BeachData extends ZoneData {
  buildings: BeachHouseData[];
  obstacles: BeachObstacle[];
  waterLine: number;
}

// Color palette
const SAND_COLOR = 0xe6c288;
const ROAD_COLOR = 0x8a7560;
const OCEAN_COLOR = 0x2e7d9e;
const FOAM_COLOR = 0xffffff;
const PALM_TRUNK = 0x8b7355;
const PALM_LEAF = 0x4a7c3a;
const BEACH_HOUSE_COLOR = 0xf5deb3;
const BOARDWALK_COLOR = 0xd2b48c;
const UMBRELLA_COLORS = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xff8c42, 0x9b5de5];

const SHACKS = [
  { name: 'Surf Shack', color: 0xff6b6b },
  { name: 'Taco Bay', color: 0x4ecdc4 },
  { name: 'Ice Cream Hut', color: 0xffe66d },
  { name: 'Fish & Chips', color: 0xff8c42 },
];

export function generateBeachLevel(scene: THREE.Scene, seed: number = 42): BeachData {
  const rng = new SeededRandom(seed);

  const buildings: BeachHouseData[] = [];
  const restaurants: RestaurantData[] = [];
  const deliveryPoints: DeliveryPointData[] = [];
  const obstacles: BeachObstacle[] = [];

  createShore(scene);

  const roads = new RoadNetwork(scene, {
    roadColor: ROAD_COLOR,
    lineColor: FOAM_COLOR,
    sidewalkColor: BOARDWALK_COLOR,
  });
  roads.generate(seed);

  // Visit the cells in random order, so shacks and drop-offs never share one
  const cells: { x: number; z: number }[] = [];
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      cells.push({ x: (col + 0.5) * CELL_SIZE, z: (row + 0.5) * CELL_SIZE });
    }
  }
  for (let i = cells.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  const lotSize = CELL_SIZE - ROAD_WIDTH;
  cells.forEach(({ x, z }, i) => {
    if (i < SHACKS.length) {
      restaurants.push(
        createRestaurant(x, z, lotSize, i, scene, { ...SHACKS[i], wallColor: BOARDWALK_COLOR })
      );
      return;
    }
    if (i < SHACKS.length + DELIVERY_POINT_COUNT) {
      deliveryPoints.push(createDeliveryPoint(x, z, lotSize, scene, BEACH_HOUSE_COLOR));
      return;
    }

    const spread = () => rng.range(-PROP_SPREAD, PROP_SPREAD);
    const type = rng.next();
    if (type < 0.3) {
      buildings.push(createBeachHouse(scene, x, z, lotSize, rng));
    } else if (type < 0.6) {
      for (let n = rng.int(2, 4); n > 0; n--) {
        obstacles.push(createPalmTree(scene, x + spread(), z + spread(), rng));
      }
    } else if (type < 0.8) {
      for (let n = rng.int(2, 4); n > 0; n--) {
        obstacles.push(createBeachUmbrella(scene, x + spread(), z + spread(), rng));
      }
    } else if (type < 0.9) {
      obstacles.push(createLifeguardTower(scene, x + spread(), z + spread()));
    }
  });

  createSeagulls(scene, rng);

  return {
    roads,
    buildings,
    restaurants,
    deliveryPoints,
    streetlights: [],
    obstacles,
    parkedCars: [],
    waterLine: WATER_LINE_Z,
  };
}

function createShore(scene: THREE.Scene): void {
  const center = WORLD_SIZE / 2;

  // Sand, ending at the water line on the north side
  const sand = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40),
    createPS1Material(SAND_COLOR, 0.06)
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(center, -0.01, center);
  scene.add(sand);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE * 2, 300),
    new THREE.MeshLambertMaterial({ color: OCEAN_COLOR, transparent: true, opacity: 0.8 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(center, -0.5, WATER_LINE_Z - 150);
  scene.add(water);

  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_SIZE * 2, 8),
    new THREE.MeshBasicMaterial({ color: FOAM_COLOR, transparent: true, opacity: 0.6 })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(center, 0.1, WATER_LINE_Z);
  scene.add(foam);

  // Fences on the three sides without water, so the map edge is visible
  const fenceMat = createPS1Material(BOARDWALK_COLOR, 0.05);
  const length = WORLD_SIZE + 4;
  for (const [x, z, w, d] of [
    [center, WORLD_SIZE + 1, length, 2],
    [-1, center, 2, length],
    [WORLD_SIZE + 1, center, 2, length],
  ]) {
    const fence = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), fenceMat);
    fence.position.set(x, 1.5, z);
    scene.add(fence);
  }
}

function createBeachHouse(
  scene: THREE.Scene,
  x: number,
  z: number,
  lotSize: number,
  rng: SeededRandom
): BeachHouseData {
  // Same footprint as city buildings, which is what the collision box is sized for
  const width = lotSize - 12 - rng.range(0, 4);
  const depth = lotSize - 12 - rng.range(0, 4);
  const height = rng.range(6, 9);
  const stiltHeight = 2;

  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const house = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    createPS1Material(BEACH_HOUSE_COLOR)
  );
  house.position.y = stiltHeight + height / 2;
  group.add(house);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(width * 0.75, 4, 4),
    createPS1Material(UMBRELLA_COLORS[rng.int(0, UMBRELLA_COLORS.length - 1)])
  );
  roof.position.y = stiltHeight + height + 2;
  roof.rotation.y = Math.PI / 4;
  group.add(roof);

  const stiltGeo = new THREE.BoxGeometry(0.6, stiltHeight, 0.6);
  const stiltMat = createPS1Material(PALM_TRUNK);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const stilt = new THREE.Mesh(stiltGeo, stiltMat);
      stilt.position.set(sx * width * 0.4, stiltHeight / 2, sz * depth * 0.4);
      group.add(stilt);
    }
  }

  scene.add(group);
  return { x, z, width, depth, height: stiltHeight + height, mesh: group };
}

function createPalmTree(scene: THREE.Scene, x: number, z: number, rng: SeededRandom): BeachObstacle {
  const trunkHeight = rng.range(8, 12);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.6, trunkHeight, 7),
    createPS1Material(PALM_TRUNK)
  );
  trunk.position.set(x, trunkHeight / 2, z);
  scene.add(trunk);

  const fronds = new THREE.Mesh(new THREE.ConeGeometry(3, 2, 7), createPS1Material(PALM_LEAF));
  fronds.position.set(x, trunkHeight, z);
  scene.add(fronds);

  return { x, z, width: 2, depth: 2, rotation: 0, type: 'palm' };
}

function createBeachUmbrella(scene: THREE.Scene, x: number, z: number, rng: SeededRandom): BeachObstacle {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 3, 6),
    createPS1Material(0x888888)
  );
  pole.position.set(x, 1.5, z);
  scene.add(pole);

  const umbrella = new THREE.Mesh(
    new THREE.ConeGeometry(2, 1, 8),
    createPS1Material(UMBRELLA_COLORS[rng.int(0, UMBRELLA_COLORS.length - 1)])
  );
  umbrella.position.set(x, 3, z);
  scene.add(umbrella);

  return { x, z, width: 2, depth: 2, rotation: 0, type: 'umbrella' };
}

function createLifeguardTower(scene: THREE.Scene, x: number, z: number): BeachObstacle {
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(4, 0.5, 4),
    createPS1Material(BOARDWALK_COLOR)
  );
  platform.position.set(x, 6, z);
  scene.add(platform);

  const postGeo = new THREE.BoxGeometry(0.3, 6, 0.3);
  const postMat = createPS1Material(0x8b4513);
  for (const px of [-1.5, 1.5]) {
    for (const pz of [-1.5, 1.5]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x + px, 3, z + pz);
      scene.add(post);
    }
  }

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(3, 2, 4), createPS1Material(0xff4444));
  canopy.position.set(x, 7.5, z);
  scene.add(canopy);

  return { x, z, width: 5, depth: 5, rotation: 0, type: 'lifeguard' };
}

function createSeagulls(scene: THREE.Scene, rng: SeededRandom): void {
  const seagullGeo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    -0.3, 0, 0,
    0, 0, 0.1,
    0.3, 0, 0,
  ]);
  seagullGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));

  // Double-sided, or they'd be invisible from the ground
  const seagullMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });

  for (let i = 0; i < 15; i++) {
    const seagull = new THREE.Mesh(seagullGeo, seagullMat);
    seagull.position.set(rng.range(0, WORLD_SIZE), rng.range(20, 35), WATER_LINE_Z + rng.range(0, 100));
    scene.add(seagull);
  }
}
