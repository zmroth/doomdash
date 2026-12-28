import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';

export interface DeliveryPointData {
  x: number;
  z: number;
  buildingX: number;
  buildingZ: number;
  width: number;
  depth: number;
  mesh: THREE.Group;
  deliveryRadius: number;
  markerLight: THREE.PointLight;
}

export function createDeliveryPoint(
  x: number,
  z: number,
  cellSize: number,
  scene: THREE.Scene,
  wallColor: number = 0x2a2a4e
): DeliveryPointData {
  const group = new THREE.Group();

  const width = cellSize - 12;
  const depth = cellSize - 12;
  const height = 60 + Math.random() * 40;

  // Tall building - slightly bluish, visible
  const buildingGeo = new THREE.BoxGeometry(width, height, depth);
  const buildingMat = createPS1Material(wallColor, 0.1);
  const building = new THREE.Mesh(buildingGeo, buildingMat);
  building.position.set(0, height / 2, 0);
  group.add(building);

  // Rooftop antenna
  const antennaGeo = new THREE.CylinderGeometry(0.1, 0.1, 8, 4);
  const antennaMat = createPS1Material(0x555555);
  const antenna = new THREE.Mesh(antennaGeo, antennaMat);
  antenna.position.set(0, height + 4, 0);
  group.add(antenna);

  // Blinking red light on top
  const markerLight = new THREE.PointLight(0xff0000, 2, 40, 2);
  markerLight.position.set(0, height + 8, 0);
  group.add(markerLight);

  // Red beacon mesh on top (visible even without PointLight)
  const beaconGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const beaconMat = createPS1Material(0xff0000, 2.0);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, height + 8, 0);
  group.add(beacon);

  // Ground marker (green ring) for delivery zone
  const markerGeo = new THREE.RingGeometry(4, 5, 16);
  const markerMat = new THREE.MeshBasicMaterial({
    color: 0x00ff00,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
  });
  const marker = new THREE.Mesh(markerGeo, markerMat);
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.1, -depth / 2 - 5);
  group.add(marker);

  group.position.set(x, 0, z);
  scene.add(group);

  return {
    x,
    z: z - depth / 2 - 5,
    buildingX: x,
    buildingZ: z,
    width,
    depth,
    mesh: group,
    deliveryRadius: 6,
    markerLight,
  };
}
