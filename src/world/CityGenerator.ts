import * as THREE from 'three';
import { SeededRandom } from '../utils/random.ts';
import {
  GRID_SIZE,
  CELL_SIZE,
  ROAD_WIDTH,
  WORLD_SIZE,
  OBSTACLE_DENSITY,
  FOG_COLOR,
} from '../config.ts';
import { RoadNetwork } from './Road.ts';
import { createBuilding, type BuildingData } from './Building.ts';
import { createRestaurant, type RestaurantData } from './Restaurant.ts';
import { createDeliveryPoint, type DeliveryPointData } from './DeliveryPoint.ts';
import { createStreetlight, type StreetlightData } from './Streetlight.ts';
import { createObstacle, type ObstacleData } from './Obstacle.ts';
import { createParkedCar, type ParkedCarData } from './ParkedCar.ts';
import { createPS1Material } from '../graphics/PS1Shader.ts';

export interface CityData {
  roads: RoadNetwork;
  buildings: BuildingData[];
  restaurants: RestaurantData[];
  deliveryPoints: DeliveryPointData[];
  streetlights: StreetlightData[];
  obstacles: ObstacleData[];
  parkedCars: ParkedCarData[];
}

export function generateCity(scene: THREE.Scene, seed: number = 42): CityData {
  const rng = new SeededRandom(seed);

  // Ground plane - brighter so off-road areas are visible, not void
  const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE + 40, WORLD_SIZE + 40);
  const groundMat = createPS1Material(0x1a1a2a, 0.06);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(WORLD_SIZE / 2, -0.01, WORLD_SIZE / 2);
  scene.add(ground);

  // Per-cell ground fills (sidewalk/lot) so no black gaps between roads and buildings
  const cellGroundMat = createPS1Material(0x333344, 0.08);
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const cx = col * CELL_SIZE + CELL_SIZE / 2;
      const cz = row * CELL_SIZE + CELL_SIZE / 2;
      const fillSize = CELL_SIZE - ROAD_WIDTH; // fill the area between roads
      const fillGeo = new THREE.PlaneGeometry(fillSize, fillSize);
      const fill = new THREE.Mesh(fillGeo, cellGroundMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(cx, 0.005, cz);
      scene.add(fill);
    }
  }

  // Roads (pass seed for deterministic segment removal)
  const roads = new RoadNetwork(scene);
  roads.generate(seed);

  const buildings: BuildingData[] = [];
  const restaurants: RestaurantData[] = [];
  const deliveryPoints: DeliveryPointData[] = [];
  const streetlights: StreetlightData[] = [];
  const obstacles: ObstacleData[] = [];
  const parkedCars: ParkedCarData[] = [];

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
      } else if (roll < 0.15) {
        cellTypes[row][col] = 'empty'; // parking lot
      } else if (roll < 0.20) {
        cellTypes[row][col] = 'delivery';
      } else {
        cellTypes[row][col] = 'building';
      }
    }
  }

  // Ensure we have exactly 5 restaurants
  let restAttempts = 0;
  while (restaurantIndex < 5 && restAttempts < 500) {
    restAttempts++;
    const row = rng.int(0, GRID_SIZE - 1);
    const col = rng.int(0, GRID_SIZE - 1);
    if (cellTypes[row][col] === 'building') {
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
    if (cellTypes[row][col] === 'building') {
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
        case 'building':
          buildings.push(createBuilding(cellX, cellZ, CELL_SIZE - ROAD_WIDTH, rng, scene));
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
        // 'empty' = parking lot, no mesh
      }
    }
  }

  // Place streetlights along roads
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (rng.chance(0.4)) {
        const x = col * CELL_SIZE + CELL_SIZE / 2;
        const z = row * CELL_SIZE + ROAD_WIDTH / 2 + 1.5;
        streetlights.push(createStreetlight(x, z, scene, rng.next() * Math.PI * 2));
      }
    }
  }
  for (let col = 0; col <= GRID_SIZE; col++) {
    for (let row = 0; row < GRID_SIZE; row++) {
      if (rng.chance(0.4)) {
        const x = col * CELL_SIZE + ROAD_WIDTH / 2 + 1.5;
        const z = row * CELL_SIZE + CELL_SIZE / 2;
        streetlights.push(createStreetlight(x, z, scene, rng.next() * Math.PI * 2));
      }
    }
  }

  // Place obstacles on road segments - varied placement (sides, center, or offset)
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (!roads.hasHSegment(row, col)) continue;
      if (rng.chance(OBSTACLE_DENSITY)) {
        const x = col * CELL_SIZE + rng.range(CELL_SIZE * 0.2, CELL_SIZE * 0.8);
        // Randomize across full road width: sides, center, or offset
        const placement = rng.next();
        let zOff: number;
        if (placement < 0.35) {
          zOff = rng.range(ROAD_WIDTH * 0.2, ROAD_WIDTH * 0.45); // right side
        } else if (placement < 0.7) {
          zOff = rng.range(-ROAD_WIDTH * 0.45, -ROAD_WIDTH * 0.2); // left side
        } else {
          zOff = rng.range(-ROAD_WIDTH * 0.15, ROAD_WIDTH * 0.15); // center
        }
        obstacles.push(createObstacle(x, row * CELL_SIZE + zOff, rng, scene));
      }
    }
  }
  for (let col = 0; col <= GRID_SIZE; col++) {
    for (let row = 0; row < GRID_SIZE; row++) {
      if (!roads.hasVSegment(row, col)) continue;
      if (rng.chance(OBSTACLE_DENSITY)) {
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
        obstacles.push(createObstacle(col * CELL_SIZE + xOff, z, rng, scene));
      }
    }
  }

  // Place parked cars along road edges
  // Horizontal roads: park cars on upper/lower edge
  for (let row = 0; row <= GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      if (!roads.hasHSegment(row, col)) continue;
      // ~35% chance of parked car per segment side
      for (const side of [-1, 1]) {
        if (rng.chance(0.35)) {
          const x = col * CELL_SIZE + rng.range(CELL_SIZE * 0.2, CELL_SIZE * 0.8);
          const z = row * CELL_SIZE + side * (ROAD_WIDTH / 2 - 1.2);
          // Face along the road (0 or PI)
          const rot = rng.chance(0.5) ? 0 : Math.PI;
          parkedCars.push(createParkedCar(x, z, rot, rng, scene));
        }
      }
    }
  }
  // Vertical roads: park cars on left/right edge
  for (let col = 0; col <= GRID_SIZE; col++) {
    for (let row = 0; row < GRID_SIZE; row++) {
      if (!roads.hasVSegment(row, col)) continue;
      for (const side of [-1, 1]) {
        if (rng.chance(0.35)) {
          const x = col * CELL_SIZE + side * (ROAD_WIDTH / 2 - 1.2);
          const z = row * CELL_SIZE + rng.range(CELL_SIZE * 0.2, CELL_SIZE * 0.8);
          // Face along the road (PI/2 or -PI/2)
          const rot = Math.PI / 2 + (rng.chance(0.5) ? 0 : Math.PI);
          parkedCars.push(createParkedCar(x, z, rot, rng, scene));
        }
      }
    }
  }

  // World boundary walls - visible barriers at map edges
  const wallMat = createPS1Material(0x444455, 0.05);
  const wallHeight = 8;
  const wallThick = 2;
  const half = WORLD_SIZE / 2;
  const wallConfigs = [
    { x: half, z: -wallThick / 2, w: WORLD_SIZE + wallThick * 2, d: wallThick },     // north
    { x: half, z: WORLD_SIZE + wallThick / 2, w: WORLD_SIZE + wallThick * 2, d: wallThick }, // south
    { x: -wallThick / 2, z: half, w: wallThick, d: WORLD_SIZE + wallThick * 2 },     // west
    { x: WORLD_SIZE + wallThick / 2, z: half, w: wallThick, d: WORLD_SIZE + wallThick * 2 }, // east
  ];
  for (const wc of wallConfigs) {
    const geo = new THREE.BoxGeometry(wc.w, wallHeight, wc.d);
    const wall = new THREE.Mesh(geo, wallMat);
    wall.position.set(wc.x, wallHeight / 2, wc.z);
    scene.add(wall);
  }

  return { roads, buildings, restaurants, deliveryPoints, streetlights, obstacles, parkedCars };
}
