import type { RoadNetwork } from './Road.ts';
import type { RestaurantData } from './Restaurant.ts';
import type { DeliveryPointData } from './DeliveryPoint.ts';
import type { StreetlightData } from './Streetlight.ts';

export interface Footprint {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface SolidProp extends Footprint {
  rotation: number;
}

/**
 * What the shared systems (collisions, zombies, deliveries, minimap) need from a zone.
 * Every zone is laid out on the grid in config.ts, with buildings, restaurants and
 * delivery points at cell centers, because collisions block out the whole cell.
 */
export interface ZoneData {
  roads: RoadNetwork;
  buildings: Footprint[];
  restaurants: RestaurantData[];
  deliveryPoints: DeliveryPointData[];
  streetlights: StreetlightData[];
  obstacles: SolidProp[];
  parkedCars: SolidProp[];
}
