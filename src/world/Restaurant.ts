import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { RESTAURANT_NAMES, RESTAURANT_COLORS } from '../config.ts';

export interface RestaurantData {
  x: number;
  z: number;
  width: number;
  depth: number;
  name: string;
  color: number;
  mesh: THREE.Group;
  pickupRadius: number;
  pickupX: number;
  pickupZ: number;
}

export interface RestaurantBrand {
  name: string;
  color: number;
  wallColor?: number;
}

export function createRestaurant(
  x: number,
  z: number,
  cellSize: number,
  index: number,
  scene: THREE.Scene,
  brand: RestaurantBrand = {
    name: RESTAURANT_NAMES[index % RESTAURANT_NAMES.length],
    color: RESTAURANT_COLORS[index % RESTAURANT_COLORS.length],
  }
): RestaurantData {
  const group = new THREE.Group();
  const { name, color } = brand;

  const width = cellSize - 12;
  const depth = cellSize - 12;
  const height = 8;

  // Main building - slightly lighter so it's visible
  const buildingGeo = new THREE.BoxGeometry(width, height, depth);
  const buildingMat = createPS1Material(brand.wallColor ?? 0x333344, 0.08);
  const building = new THREE.Mesh(buildingGeo, buildingMat);
  building.position.set(0, height / 2, 0);
  group.add(building);

  // Neon sign (bright emissive colored box on front)
  const signGeo = new THREE.BoxGeometry(width * 0.6, 1.5, 0.3);
  const signMat = createPS1Material(color, 1.2);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(0, height + 1, -depth / 2 - 0.2);
  group.add(sign);

  // Neon light
  const neonLight = new THREE.PointLight(color, 2, 20, 2);
  neonLight.position.set(0, height + 1, -depth / 2 - 1);
  group.add(neonLight);

  // Awning
  const awningGeo = new THREE.BoxGeometry(width * 0.8, 0.3, 2);
  const awningMat = createPS1Material(color, 0.3);
  const awning = new THREE.Mesh(awningGeo, awningMat);
  awning.position.set(0, height * 0.7, -depth / 2 - 1);
  group.add(awning);

  // Ground marker - colored ring around pickup zone
  const markerGeo = new THREE.RingGeometry(6, 7, 16);
  const markerMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const marker = new THREE.Mesh(markerGeo, markerMat);
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.05, -depth / 2 - 4);
  group.add(marker);

  group.position.set(x, 0, z);
  scene.add(group);

  return {
    x,
    z,
    width,
    depth,
    name,
    color,
    mesh: group,
    pickupRadius: 8,
    pickupX: x,
    pickupZ: z - depth / 2 - 4,
  };
}
