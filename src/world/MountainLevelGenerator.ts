import * as THREE from 'three';
import { SeededRandom } from '../utils/random.ts';
import {
  GRID_SIZE,
  CELL_SIZE,
  ROAD_WIDTH,
  WORLD_SIZE,
  OBSTACLE_DENSITY,
} from '../config.ts';
import { RoadNetwork } from './Road.ts';
import { createRestaurant, type RestaurantData } from './Restaurant.ts';
import { createDeliveryPoint, type DeliveryPointData } from './DeliveryPoint.ts';
import { createStreetlight, type StreetlightData } from './Streetlight.ts';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import type { SolidProp, ZoneData } from './Zone.ts';

// Mountain color palette
const MOUNTAIN_COLORS = {
  PINE_GREEN: 0x2d4a2d,
  DARK_PINE: 0x1a3d1a,
  SNOW_WHITE: 0xe8f0f8,
  WOOD_BROWN: 0x5c4033,
  DARK_WOOD: 0x3d2817,
  STONE_GRAY: 0x6b7280,
  ROCK_DARK: 0x4a5568,
  FOG_GRAY: 0xb8c5d0,
  DIRT_PATH: 0x8b7355,
};

export interface MountainObstacleData {
  x: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
  mesh: THREE.Object3D;
}

export interface MountainCabinData {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  mesh: THREE.Group;
}

export interface MountainData extends ZoneData {
  buildings: MountainCabinData[];
}

function createMountainObstacle(
  x: number,
  z: number,
  rng: SeededRandom,
  scene: THREE.Scene
): MountainObstacleData {
  const type = rng.int(0, 5);
  let mesh: THREE.Mesh | THREE.Group;
  let width: number;
  let depth: number;
  let rotation: number | undefined;

  switch (type) {
    case 0: {
      // Large boulder
      width = 3;
      depth = 3;
      const rockGeo = new THREE.DodecahedronGeometry(1.8, 0);
      const rockMat = createPS1Material(MOUNTAIN_COLORS.ROCK_DARK, 0.05);
      mesh = new THREE.Mesh(rockGeo, rockMat);
      mesh.position.set(x, 1.2, z);
      mesh.rotation.y = rng.range(0, Math.PI * 2);
      mesh.scale.set(1, 0.7 + rng.range(0, 0.3), 1);
      break;
    }
    case 1: {
      // Fallen log
      width = 6;
      depth = 1.5;
      const logGeo = new THREE.CylinderGeometry(0.6, 0.7, 6, 6);
      const logMat = createPS1Material(MOUNTAIN_COLORS.DARK_WOOD, 0.05);
      mesh = new THREE.Mesh(logGeo, logMat);
      mesh.position.set(x, 0.6, z);
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = rng.range(0, Math.PI * 2);
      rotation = mesh.rotation.z + Math.PI / 2; // lying down, so z is its heading
      break;
    }
    case 2: {
      // Snow pile
      width = 4;
      depth = 4;
      const snowGeo = new THREE.ConeGeometry(2, 1.5, 8);
      const snowMat = createPS1Material(MOUNTAIN_COLORS.SNOW_WHITE, 0.3);
      mesh = new THREE.Mesh(snowGeo, snowMat);
      mesh.position.set(x, 0.75, z);
      mesh.rotation.y = rng.range(0, Math.PI * 2);
      break;
    }
    case 3: {
      // Rock cluster
      width = 2.5;
      depth = 2.5;
      const group = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const rockGeo = new THREE.DodecahedronGeometry(0.5 + rng.range(0, 0.4), 0);
        const rockMat = createPS1Material(MOUNTAIN_COLORS.STONE_GRAY, 0.05);
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.position.set(
          rng.range(-0.8, 0.8),
          0.3 + rng.range(0, 0.2),
          rng.range(-0.8, 0.8)
        );
        rock.rotation.set(
          rng.range(0, Math.PI),
          rng.range(0, Math.PI),
          rng.range(0, Math.PI)
        );
        group.add(rock);
      }
      group.position.set(x, 0, z);
      mesh = group;
      break;
    }
    case 4: {
      // Wooden guardrail section (fallen/broken)
      width = 4;
      depth = 0.5;
      const group = new THREE.Group();

      // Rail posts
      for (let i = 0; i < 3; i++) {
        const postGeo = new THREE.BoxGeometry(0.2, 1, 0.2);
        const postMat = createPS1Material(MOUNTAIN_COLORS.WOOD_BROWN, 0.05);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(i * 2 - 2, 0.5, 0);
        group.add(post);
      }

      // Rail beam (fallen/angled)
      const beamGeo = new THREE.BoxGeometry(4, 0.2, 0.3);
      const beamMat = createPS1Material(MOUNTAIN_COLORS.WOOD_BROWN, 0.05);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, 0.3, 0);
      beam.rotation.z = rng.range(-0.3, 0.3);
      group.add(beam);

      group.position.set(x, 0, z);
      group.rotation.y = rng.range(0, Math.PI * 2);
      mesh = group;
      break;
    }
    default: {
      // Wildlife obstacle (deer statue - replace some zombies)
      width = 1.5;
      depth = 2;
      const group = new THREE.Group();

      // Body
      const bodyGeo = new THREE.BoxGeometry(0.8, 1.2, 1.5);
      const furMat = createPS1Material(0x8b6f47, 0.05);
      const body = new THREE.Mesh(bodyGeo, furMat);
      body.position.set(0, 1, 0);
      group.add(body);

      // Head
      const headGeo = new THREE.BoxGeometry(0.6, 0.8, 0.6);
      const head = new THREE.Mesh(headGeo, furMat);
      head.position.set(0, 1.8, 0.8);
      group.add(head);

      // Simple antlers
      const antlerGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 4);
      const antlerMat = createPS1Material(0x5c4033, 0.02);
      const antler1 = new THREE.Mesh(antlerGeo, antlerMat);
      antler1.position.set(-0.25, 2.3, 0.8);
      antler1.rotation.z = -0.3;
      group.add(antler1);
      const antler2 = new THREE.Mesh(antlerGeo, antlerMat);
      antler2.position.set(0.25, 2.3, 0.8);
      antler2.rotation.z = 0.3;
      group.add(antler2);

      group.position.set(x, 0, z);
      group.rotation.y = rng.range(0, Math.PI * 2);
      mesh = group;
      break;
    }
  }

  scene.add(mesh);
  return { x, z, width, depth, rotation: rotation ?? mesh.rotation.y, mesh };
}

function createPineTree(
  x: number,
  z: number,
  rng: SeededRandom,
  scene: THREE.Scene
): SolidProp {
  const group = new THREE.Group();

  // Trunk
  const trunkHeight = 4 + rng.range(0, 3);
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, trunkHeight, 6);
  const trunkMat = createPS1Material(MOUNTAIN_COLORS.DARK_WOOD, 0.05);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = trunkHeight / 2;
  group.add(trunk);

  // Pine foliage - layered cones
  const layerCount = 3 + rng.int(0, 2);
  for (let i = 0; i < layerCount; i++) {
    const layerSize = 2 - i * 0.3;
    const layerHeight = 2 + rng.range(-0.3, 0.3);
    const coneGeo = new THREE.ConeGeometry(layerSize, layerHeight, 6);
    const pineMat = createPS1Material(
      i % 2 === 0 ? MOUNTAIN_COLORS.PINE_GREEN : MOUNTAIN_COLORS.DARK_PINE,
      0.05
    );
    const cone = new THREE.Mesh(coneGeo, pineMat);
    cone.position.y = trunkHeight - 1 + i * 1.5;
    group.add(cone);
  }

  group.position.set(x, 0, z);
  scene.add(group);
  return { x, z, width: 2, depth: 2, rotation: 0 };
}

function createMountainCabin(
  x: number,
  z: number,
  cellSize: number,
  rng: SeededRandom,
  scene: THREE.Scene
): MountainCabinData {
  const margin = 6; // same footprint as city buildings, to match the collision box
  const width = cellSize - margin * 2 - rng.range(0, 4);
  const depth = cellSize - margin * 2 - rng.range(0, 4);
  const height = 6 + rng.range(0, 4);

  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // Main cabin structure
  const cabinGeo = new THREE.BoxGeometry(width, height, depth);
  const cabinMat = createPS1Material(MOUNTAIN_COLORS.WOOD_BROWN, 0.05);
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.y = height / 2;
  group.add(cabin);

  // Peaked roof
  const roofGeo = new THREE.ConeGeometry(width * 0.7, height * 0.4, 4);
  const roofMat = createPS1Material(MOUNTAIN_COLORS.DARK_WOOD, 0.05);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = height + height * 0.2;
  roof.rotation.y = Math.PI / 4;
  group.add(roof);

  // Windows with warm light
  const windowCount = rng.int(2, 4);
  for (let i = 0; i < windowCount; i++) {
    const lit = rng.chance(0.6); // 60% chance of lit window
    const windowGeo = new THREE.BoxGeometry(0.8, 1, 0.05);
    const windowMat = createPS1Material(
      lit ? 0xffaa44 : 0x2a2a3e,
      lit ? 1.5 : 0.02
    );
    const window = new THREE.Mesh(windowGeo, windowMat);
    window.position.set(
      (i - windowCount / 2 + 0.5) * 2,
      height * 0.4,
      depth / 2 + 0.1
    );
    group.add(window);
  }

  // Chimney (sometimes)
  if (rng.chance(0.7)) {
    const chimneyGeo = new THREE.BoxGeometry(0.8, height * 0.6, 0.8);
    const chimneyMat = createPS1Material(MOUNTAIN_COLORS.STONE_GRAY, 0.05);
    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.position.set(width * 0.3, height + height * 0.3, 0);
    group.add(chimney);

    // Smoke effect (simple particle)
    if (rng.chance(0.5)) {
      const smokeGeo = new THREE.SphereGeometry(0.4, 4, 4);
      const smokeMat = createPS1Material(MOUNTAIN_COLORS.FOG_GRAY, 0.1);
      const smoke = new THREE.Mesh(smokeGeo, smokeMat);
      smoke.position.set(width * 0.3, height + height * 0.6, 0);
      group.add(smoke);
    }
  }

  scene.add(group);
  return { x, z, width, depth, height, mesh: group };
}

export function generateMountainLevel(scene: THREE.Scene, seed: number = 42): MountainData {
  const rng = new SeededRandom(seed);

  // Mountain ground - darker, more natural
  const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40);
  const groundMat = createPS1Material(MOUNTAIN_COLORS.DARK_PINE, 0.06);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_SIZE / 2, -0.01, WORLD_SIZE / 2);
  scene.add(ground);

  // Cell ground fills - dirt/pine needle covered paths
  const cellGroundMat = createPS1Material(MOUNTAIN_COLORS.DIRT_PATH, 0.08);
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const cx = col * CELL_SIZE + CELL_SIZE / 2;
      const cz = row * CELL_SIZE + CELL_SIZE / 2;
      const fillSize = CELL_SIZE - ROAD_WIDTH;
      const fillGeo = new THREE.PlaneGeometry(fillSize, fillSize);
      const fill = new THREE.Mesh(fillGeo, cellGroundMat);
      fill.rotation.x = -Math.PI / 2;
      // Add slight elevation variation for mountainous feel
      fill.position.set(cx, 0.005 + rng.range(0, 0.1), cz);
      scene.add(fill);
    }
  }

  // Mountain roads (winding dirt/gravel paths)
  const roads = new RoadNetwork(scene);
  roads.generate(seed);

  const cabins: MountainCabinData[] = [];
  const restaurants: RestaurantData[] = [];
  const deliveryPoints: DeliveryPointData[] = [];
  const streetlights: StreetlightData[] = [];
  const obstacles: SolidProp[] = [];

  let restaurantIndex = 0;

  // Assign cell types
  const cellTypes: string[][] = [];
  for (let row = 0; row < GRID_SIZE; row++) {
    cellTypes[row] = [];
    for (let col = 0; col < GRID_SIZE; col++) {
      const roll = rng.next();
      if (roll < 0.10 && restaurantIndex < 5) {
        cellTypes[row][col] = 'restaurant';
        restaurantIndex++;
      } else if (roll < 0.30) {
        cellTypes[row][col] = 'forest'; // dense trees
      } else if (roll < 0.35) {
        cellTypes[row][col] = 'delivery';
      } else if (roll < 0.65) {
        cellTypes[row][col] = 'cabin';
      } else {
        cellTypes[row][col] = 'clearing'; // open area with scattered trees
      }
    }
  }

  // Ensure we have exactly 5 restaurants
  let restAttempts = 0;
  while (restaurantIndex < 5 && restAttempts < 500) {
    restAttempts++;
    const row = rng.int(0, GRID_SIZE - 1);
    const col = rng.int(0, GRID_SIZE - 1);
    if (cellTypes[row][col] === 'cabin') {
      cellTypes[row][col] = 'restaurant';
      restaurantIndex++;
    }
  }

  // Ensure at least 6 delivery points
  let dpCount = 0;
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (cellTypes[row][col] === 'delivery') dpCount++;
    }
  }
  let dpAttempts = 0;
  while (dpCount < 6 && dpAttempts < 500) {
    dpAttempts++;
    const row = rng.int(0, GRID_SIZE - 1);
    const col = rng.int(0, GRID_SIZE - 1);
    if (cellTypes[row][col] === 'cabin') {
      cellTypes[row][col] = 'delivery';
      dpCount++;
    }
  }

  restaurantIndex = 0;

  // Generate cells
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const cellX = col * CELL_SIZE + CELL_SIZE / 2;
      const cellZ = row * CELL_SIZE + CELL_SIZE / 2;

      switch (cellTypes[row][col]) {
        case 'cabin':
          cabins.push(createMountainCabin(cellX, cellZ, CELL_SIZE - ROAD_WIDTH, rng, scene));
          break;
        case 'restaurant':
          restaurants.push(
            createRestaurant(cellX, cellZ, CELL_SIZE - ROAD_WIDTH, restaurantIndex, scene)
          );
          restaurantIndex++;
          break;
        case 'delivery':
          deliveryPoints.push(
            createDeliveryPoint(cellX, cellZ, CELL_SIZE - ROAD_WIDTH, scene)
          );
          break;
        case 'forest':
          // Dense forest - many trees
          for (let i = 0; i < 8; i++) {
            const tx = cellX + rng.range(-10, 10);
            const tz = cellZ + rng.range(-10, 10);
            obstacles.push(createPineTree(tx, tz, rng, scene));
          }
          break;
        case 'clearing':
          // Scattered trees
          for (let i = 0; i < 3; i++) {
            const tx = cellX + rng.range(-12, 12);
            const tz = cellZ + rng.range(-12, 12);
            obstacles.push(createPineTree(tx, tz, rng, scene));
          }
          break;
      }
    }
  }

  // Place streetlights along roads (fewer than city, more like trail markers)
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (rng.chance(0.2)) {
        const x = col * CELL_SIZE + CELL_SIZE / 2;
        const z = row * CELL_SIZE + ROAD_WIDTH / 2 + 1.5;
        streetlights.push(createStreetlight(x, z, scene, rng.next() * Math.PI * 2));
      }
    }
  }
  for (let col = 0; col <= GRID_SIZE; col++) {
    for (let row = 0; row < GRID_SIZE; row++) {
      if (rng.chance(0.2)) {
        const x = col * CELL_SIZE + ROAD_WIDTH / 2 + 1.5;
        const z = row * CELL_SIZE + CELL_SIZE / 2;
        streetlights.push(createStreetlight(x, z, scene, rng.next() * Math.PI * 2));
      }
    }
  }

  // Place mountain obstacles on road segments
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (!roads.hasHSegment(row, col)) continue;
      if (rng.chance(OBSTACLE_DENSITY * 1.2)) { // Slightly more obstacles in mountains
        const x = col * CELL_SIZE + rng.range(CELL_SIZE * 0.2, CELL_SIZE * 0.8);
        const placement = rng.next();
        let zOff: number;
        if (placement < 0.35) {
          zOff = rng.range(ROAD_WIDTH * 0.2, ROAD_WIDTH * 0.45);
        } else if (placement < 0.7) {
          zOff = rng.range(-ROAD_WIDTH * 0.45, -ROAD_WIDTH * 0.2);
        } else {
          zOff = rng.range(-ROAD_WIDTH * 0.15, ROAD_WIDTH * 0.15);
        }
        obstacles.push(createMountainObstacle(x, row * CELL_SIZE + zOff, rng, scene));
      }
    }
  }
  for (let col = 0; col <= GRID_SIZE; col++) {
    for (let row = 0; row < GRID_SIZE; row++) {
      if (!roads.hasVSegment(row, col)) continue;
      if (rng.chance(OBSTACLE_DENSITY * 1.2)) {
        const z = row * CELL_SIZE + rng.range(CELL_SIZE * 0.2, CELL_SIZE * 0.8);
        const placement = rng.next();
        let xOff: number;
        if (placement < 0.35) {
          xOff = rng.range(ROAD_WIDTH * 0.2, ROAD_WIDTH * 0.45);
        } else if (placement < 0.7) {
          xOff = rng.range(-ROAD_WIDTH * 0.45, -ROAD_WIDTH * 0.2);
        } else {
          xOff = rng.range(-ROAD_WIDTH * 0.15, ROAD_WIDTH * 0.15);
        }
        obstacles.push(createMountainObstacle(col * CELL_SIZE + xOff, z, rng, scene));
      }
    }
  }

  // Add guardrails along some road edges (cliff edges)
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (!roads.hasHSegment(row, col)) continue;
      if (rng.chance(0.15)) {
        const x = col * CELL_SIZE + CELL_SIZE / 2;
        const z = row * CELL_SIZE + (rng.chance(0.5) ? ROAD_WIDTH / 2 : -ROAD_WIDTH / 2);
        const group = new THREE.Group();

        for (let i = 0; i < 3; i++) {
          const postGeo = new THREE.BoxGeometry(0.2, 1.2, 0.2);
          const postMat = createPS1Material(MOUNTAIN_COLORS.WOOD_BROWN, 0.05);
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set((i - 1) * 3, 0.6, 0);
          group.add(post);
        }

        const railGeo = new THREE.BoxGeometry(9, 0.2, 0.2);
        const railMat = createPS1Material(MOUNTAIN_COLORS.WOOD_BROWN, 0.05);
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(0, 0.9, 0);
        group.add(rail);

        group.position.set(x, 0, z);
        scene.add(group);
      }
    }
  }

  // World boundary walls - rocky mountain walls
  const wallMat = createPS1Material(MOUNTAIN_COLORS.ROCK_DARK, 0.05);
  const wallHeight = 12;
  const wallThick = 3;
  const half = WORLD_SIZE / 2;
  const wallConfigs = [
    { x: half, z: -wallThick / 2, w: WORLD_SIZE + wallThick * 2, d: wallThick },
    { x: half, z: WORLD_SIZE + wallThick / 2, w: WORLD_SIZE + wallThick * 2, d: wallThick },
    { x: -wallThick / 2, z: half, w: wallThick, d: WORLD_SIZE + wallThick * 2 },
    { x: WORLD_SIZE + wallThick / 2, z: half, w: wallThick, d: WORLD_SIZE + wallThick * 2 },
  ];
  for (const wc of wallConfigs) {
    const geo = new THREE.BoxGeometry(wc.w, wallHeight, wc.d);
    const wall = new THREE.Mesh(geo, wallMat);
    wall.position.set(wc.x, wallHeight / 2, wc.z);
    scene.add(wall);
  }

  // Add fog/mist particles
  const mistGroup = new THREE.Group();
  const mistGeo = new THREE.SphereGeometry(8, 6, 6);
  const mistMat = createPS1Material(MOUNTAIN_COLORS.FOG_GRAY, 0.05);
  for (let i = 0; i < 25; i++) {
    const mist = new THREE.Mesh(mistGeo, mistMat);
    mist.position.set(
      rng.range(0, WORLD_SIZE),
      rng.range(5, 20),
      rng.range(0, WORLD_SIZE)
    );
    mist.scale.set(
      1 + rng.range(0, 1),
      0.3 + rng.range(0, 0.2),
      1 + rng.range(0, 1)
    );
    mistGroup.add(mist);
  }
  scene.add(mistGroup);

  return {
    roads,
    buildings: cabins,
    restaurants,
    deliveryPoints,
    streetlights,
    obstacles,
    parkedCars: [],
  };
}
