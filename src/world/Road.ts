import * as THREE from 'three';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { GRID_SIZE, CELL_SIZE, ROAD_WIDTH, WORLD_SIZE } from '../config.ts';

export interface RoadNode {
  x: number;
  z: number;
  neighbors: RoadNode[];
}

export interface RoadNetworkOptions {
  roadColor?: number;
  lineColor?: number;
  sidewalkColor?: number;
}

export class RoadNetwork {
  nodes: RoadNode[][] = [];
  private roadMeshes: THREE.Mesh[] = [];

  // Track which road segments exist (for varied layout)
  hSegments: boolean[][] = []; // hSegments[row][col] = horizontal segment from col to col+1 at row
  vSegments: boolean[][] = []; // vSegments[row][col] = vertical segment from row to row+1 at col

  constructor(private scene: THREE.Scene, private options?: RoadNetworkOptions) {}

  generate(seed: number = 42): void {
    // Road surface - visible gray, slightly emissive so always readable
    const roadMat = createPS1Material(this.options?.roadColor ?? 0x555566, 0.08);
    // Lane markings - bright yellow, strong emissive
    const linesMat = createPS1Material(this.options?.lineColor ?? 0xdddd44, 0.8);
    // Sidewalks - lighter than road for clear edge definition
    const sidewalkMat = createPS1Material(this.options?.sidewalkColor ?? 0x666677, 0.06);

    // Initialize all segments as present
    for (let row = 0; row <= GRID_SIZE; row++) {
      this.hSegments[row] = [];
      for (let col = 0; col < GRID_SIZE; col++) {
        this.hSegments[row][col] = true;
      }
    }
    for (let row = 0; row < GRID_SIZE; row++) {
      this.vSegments[row] = [];
      for (let col = 0; col <= GRID_SIZE; col++) {
        this.vSegments[row][col] = true;
      }
    }

    // Remove some interior road segments to break up the grid
    // Never remove border roads (row 0, row GRID_SIZE, col 0, col GRID_SIZE)
    // Use a simple seeded random for deterministic removal
    let rngState = seed;
    const rng = () => {
      rngState = (rngState * 1103515245 + 12345) & 0x7fffffff;
      return (rngState >>> 16) / 32768;
    };

    // Remove ~25% of interior horizontal segments
    for (let row = 1; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        if (rng() < 0.25) {
          // Don't remove if it would isolate a node
          // (keep segment if removing would leave a node with < 2 connections)
          if (this.canRemoveH(row, col)) {
            this.hSegments[row][col] = false;
          }
        }
      }
    }

    // Remove ~25% of interior vertical segments
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 1; col < GRID_SIZE; col++) {
        if (rng() < 0.25) {
          if (this.canRemoveV(row, col)) {
            this.vSegments[row][col] = false;
          }
        }
      }
    }

    // Verify global connectivity via BFS and restore segments if needed
    this.ensureConnectivity();

    // Create intersection nodes
    for (let row = 0; row <= GRID_SIZE; row++) {
      this.nodes[row] = [];
      for (let col = 0; col <= GRID_SIZE; col++) {
        this.nodes[row][col] = {
          x: col * CELL_SIZE,
          z: row * CELL_SIZE,
          neighbors: [],
        };
      }
    }

    // Link neighbors only where road segments exist
    for (let row = 0; row <= GRID_SIZE; row++) {
      for (let col = 0; col <= GRID_SIZE; col++) {
        const node = this.nodes[row][col];
        // Right neighbor (horizontal segment)
        if (col < GRID_SIZE && this.hSegments[row][col]) {
          node.neighbors.push(this.nodes[row][col + 1]);
        }
        // Left neighbor
        if (col > 0 && this.hSegments[row][col - 1]) {
          node.neighbors.push(this.nodes[row][col - 1]);
        }
        // Down neighbor (vertical segment)
        if (row < GRID_SIZE && this.vSegments[row][col]) {
          node.neighbors.push(this.nodes[row + 1][col]);
        }
        // Up neighbor
        if (row > 0 && this.vSegments[row - 1][col]) {
          node.neighbors.push(this.nodes[row - 1][col]);
        }
      }
    }

    // Render horizontal road segments
    for (let row = 0; row <= GRID_SIZE; row++) {
      // Find contiguous runs of segments for efficient mesh creation
      let runStart = -1;
      for (let col = 0; col <= GRID_SIZE; col++) {
        const exists = col < GRID_SIZE && this.hSegments[row][col];
        if (exists && runStart === -1) {
          runStart = col;
        }
        if ((!exists || col === GRID_SIZE) && runStart !== -1) {
          const endCol = exists ? col + 1 : col;
          const startX = runStart * CELL_SIZE;
          const endX = endCol * CELL_SIZE;
          const length = endX - startX;
          const centerX = (startX + endX) / 2;
          const z = row * CELL_SIZE;

          // Road surface
          const roadGeo = new THREE.PlaneGeometry(length, ROAD_WIDTH);
          const road = new THREE.Mesh(roadGeo, roadMat);
          road.rotation.x = -Math.PI / 2;
          road.position.set(centerX, 0.01, z);
          this.scene.add(road);
          this.roadMeshes.push(road);

          // Center line
          const lineGeo = new THREE.PlaneGeometry(length, 0.3);
          const line = new THREE.Mesh(lineGeo, linesMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(centerX, 0.02, z);
          this.scene.add(line);

          // Sidewalks
          for (const side of [-1, 1]) {
            const swGeo = new THREE.PlaneGeometry(length, 2.5);
            const sw = new THREE.Mesh(swGeo, sidewalkMat);
            sw.rotation.x = -Math.PI / 2;
            sw.position.set(centerX, 0.08, z + side * (ROAD_WIDTH / 2 + 1.25));
            this.scene.add(sw);
          }

          runStart = -1;
        }
      }
    }

    // Render vertical road segments
    for (let col = 0; col <= GRID_SIZE; col++) {
      let runStart = -1;
      for (let row = 0; row <= GRID_SIZE; row++) {
        const exists = row < GRID_SIZE && this.vSegments[row][col];
        if (exists && runStart === -1) {
          runStart = row;
        }
        if ((!exists || row === GRID_SIZE) && runStart !== -1) {
          const endRow = exists ? row + 1 : row;
          const startZ = runStart * CELL_SIZE;
          const endZ = endRow * CELL_SIZE;
          const length = endZ - startZ;
          const centerZ = (startZ + endZ) / 2;
          const x = col * CELL_SIZE;

          const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, length);
          const road = new THREE.Mesh(roadGeo, roadMat);
          road.rotation.x = -Math.PI / 2;
          road.position.set(x, 0.01, centerZ);
          this.scene.add(road);
          this.roadMeshes.push(road);

          const lineGeo = new THREE.PlaneGeometry(0.3, length);
          const line = new THREE.Mesh(lineGeo, linesMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(x, 0.02, centerZ);
          this.scene.add(line);

          for (const side of [-1, 1]) {
            const swGeo = new THREE.PlaneGeometry(2.5, length);
            const sw = new THREE.Mesh(swGeo, sidewalkMat);
            sw.rotation.x = -Math.PI / 2;
            sw.position.set(x + side * (ROAD_WIDTH / 2 + 1.25), 0.08, centerZ);
            this.scene.add(sw);
          }

          runStart = -1;
        }
      }
    }

    // Intersection pads (where roads cross) - fill in gaps
    for (let row = 0; row <= GRID_SIZE; row++) {
      for (let col = 0; col <= GRID_SIZE; col++) {
        const hasAny = this.nodeHasRoads(row, col);
        if (hasAny) {
          const padGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH);
          const pad = new THREE.Mesh(padGeo, roadMat);
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(col * CELL_SIZE, 0.01, row * CELL_SIZE);
          this.scene.add(pad);
        }
      }
    }
  }

  /** Check if removing horizontal segment at (row, col) keeps all nodes connected enough */
  private canRemoveH(row: number, col: number): boolean {
    // Count connections for left node (row, col) and right node (row, col+1)
    const leftConns = this.countNodeConnections(row, col) - 1;
    const rightConns = this.countNodeConnections(row, col + 1) - 1;
    return leftConns >= 2 && rightConns >= 2;
  }

  private canRemoveV(row: number, col: number): boolean {
    const topConns = this.countNodeConnections(row, col) - 1;
    const bottomConns = this.countNodeConnections(row + 1, col) - 1;
    return topConns >= 2 && bottomConns >= 2;
  }

  private countNodeConnections(row: number, col: number): number {
    let count = 0;
    if (col < GRID_SIZE && this.hSegments[row]?.[col]) count++;
    if (col > 0 && this.hSegments[row]?.[col - 1]) count++;
    if (row < GRID_SIZE && this.vSegments[row]?.[col]) count++;
    if (row > 0 && this.vSegments[row - 1]?.[col]) count++;
    return count;
  }

  private nodeHasRoads(row: number, col: number): boolean {
    return this.countNodeConnections(row, col) > 0;
  }

  /** BFS from (0,0) to ensure all nodes with connections are reachable.
   *  Restores removed segments to reconnect isolated components. */
  private ensureConnectivity(): void {
    const visited = Array.from({ length: GRID_SIZE + 1 }, () =>
      new Array(GRID_SIZE + 1).fill(false)
    );
    const queue: [number, number][] = [[0, 0]];
    visited[0][0] = true;

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      // Right
      if (c < GRID_SIZE && this.hSegments[r][c] && !visited[r][c + 1]) {
        visited[r][c + 1] = true;
        queue.push([r, c + 1]);
      }
      // Left
      if (c > 0 && this.hSegments[r][c - 1] && !visited[r][c - 1]) {
        visited[r][c - 1] = true;
        queue.push([r, c - 1]);
      }
      // Down
      if (r < GRID_SIZE && this.vSegments[r][c] && !visited[r + 1][c]) {
        visited[r + 1][c] = true;
        queue.push([r + 1, c]);
      }
      // Up
      if (r > 0 && this.vSegments[r - 1][c] && !visited[r - 1][c]) {
        visited[r - 1][c] = true;
        queue.push([r - 1, c]);
      }
    }

    // Find unreachable nodes that have connections and restore a path
    for (let r = 0; r <= GRID_SIZE; r++) {
      for (let c = 0; c <= GRID_SIZE; c++) {
        if (!visited[r][c] && this.countNodeConnections(r, c) > 0) {
          // Restore segments toward (0,0) until connected to visited set
          this.restorePath(r, c, visited);
        }
      }
    }
  }

  /** Restore segments from an isolated node toward the visited set */
  private restorePath(
    startR: number,
    startC: number,
    visited: boolean[][]
  ): void {
    let r = startR;
    let c = startC;
    const maxSteps = GRID_SIZE * 2;
    for (let step = 0; step < maxSteps; step++) {
      if (visited[r][c]) {
        // Re-BFS from here to mark newly connected nodes
        const queue: [number, number][] = [[r, c]];
        while (queue.length > 0) {
          const [nr, nc] = queue.shift()!;
          if (nc < GRID_SIZE && this.hSegments[nr][nc] && !visited[nr][nc + 1]) {
            visited[nr][nc + 1] = true;
            queue.push([nr, nc + 1]);
          }
          if (nc > 0 && this.hSegments[nr][nc - 1] && !visited[nr][nc - 1]) {
            visited[nr][nc - 1] = true;
            queue.push([nr, nc - 1]);
          }
          if (nr < GRID_SIZE && this.vSegments[nr][nc] && !visited[nr + 1][nc]) {
            visited[nr + 1][nc] = true;
            queue.push([nr + 1, nc]);
          }
          if (nr > 0 && this.vSegments[nr - 1][nc] && !visited[nr - 1][nc]) {
            visited[nr - 1][nc] = true;
            queue.push([nr - 1, nc]);
          }
        }
        return;
      }
      visited[r][c] = true;

      // Move toward center of grid (likely to hit visited nodes faster)
      const midR = Math.floor(GRID_SIZE / 2);
      const midC = Math.floor(GRID_SIZE / 2);
      const dr = Math.sign(midR - r);
      const dc = Math.sign(midC - c);

      // Prefer vertical then horizontal movement
      if (dr !== 0) {
        const segR = dr > 0 ? r : r - 1;
        if (segR >= 0 && segR < GRID_SIZE) {
          this.vSegments[segR][c] = true;
          r += dr;
          continue;
        }
      }
      if (dc !== 0) {
        const segC = dc > 0 ? c : c - 1;
        if (segC >= 0 && segC < GRID_SIZE) {
          this.hSegments[r][segC] = true;
          c += dc;
          continue;
        }
      }
      break;
    }
  }

  /** Check if a horizontal road segment exists at grid position */
  hasHSegment(row: number, col: number): boolean {
    return this.hSegments[row]?.[col] ?? false;
  }

  /** Check if a vertical road segment exists at grid position */
  hasVSegment(row: number, col: number): boolean {
    return this.vSegments[row]?.[col] ?? false;
  }

  /** A* pathfinding on the road grid */
  findPath(startX: number, startZ: number, endX: number, endZ: number): THREE.Vector2[] {
    const startNode = this.getNearestNode(startX, startZ);
    const endNode = this.getNearestNode(endX, endZ);

    if (startNode === endNode) return [new THREE.Vector2(endX, endZ)];

    const openSet = new Set<RoadNode>([startNode]);
    const cameFrom = new Map<RoadNode, RoadNode>();
    const gScore = new Map<RoadNode, number>();
    const fScore = new Map<RoadNode, number>();

    gScore.set(startNode, 0);
    fScore.set(startNode, this.heuristic(startNode, endNode));

    while (openSet.size > 0) {
      let current: RoadNode | null = null;
      let bestF = Infinity;
      for (const node of openSet) {
        const f = fScore.get(node) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          current = node;
        }
      }

      if (!current) break;
      if (current === endNode) {
        const path: THREE.Vector2[] = [];
        let node: RoadNode | undefined = current;
        while (node) {
          path.unshift(new THREE.Vector2(node.x, node.z));
          node = cameFrom.get(node);
        }
        path.push(new THREE.Vector2(endX, endZ));
        return path;
      }

      openSet.delete(current);

      for (const neighbor of current.neighbors) {
        const tentativeG = (gScore.get(current) ?? Infinity) + CELL_SIZE;
        if (tentativeG < (gScore.get(neighbor) ?? Infinity)) {
          cameFrom.set(neighbor, current);
          gScore.set(neighbor, tentativeG);
          fScore.set(neighbor, tentativeG + this.heuristic(neighbor, endNode));
          openSet.add(neighbor);
        }
      }
    }

    return [new THREE.Vector2(endX, endZ)];
  }

  private getNearestNode(x: number, z: number): RoadNode {
    const col = Math.round(x / CELL_SIZE);
    const row = Math.round(z / CELL_SIZE);
    const clampedCol = Math.max(0, Math.min(GRID_SIZE, col));
    const clampedRow = Math.max(0, Math.min(GRID_SIZE, row));
    return this.nodes[clampedRow][clampedCol];
  }

  private heuristic(a: RoadNode, b: RoadNode): number {
    return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  }

  isOnRoad(x: number, z: number): boolean {
    const halfRoad = ROAD_WIDTH / 2;

    // Check horizontal road: nearest row grid line
    const nearestRow = Math.round(z / CELL_SIZE);
    const rowZ = nearestRow * CELL_SIZE;
    if (Math.abs(z - rowZ) < halfRoad) {
      // Which horizontal segment? col = floor(x / CELL_SIZE)
      const col = Math.floor(x / CELL_SIZE);
      if (col >= 0 && col < GRID_SIZE && this.hSegments[nearestRow]?.[col]) {
        return true;
      }
    }

    // Check vertical road: nearest column grid line
    const nearestCol = Math.round(x / CELL_SIZE);
    const colX = nearestCol * CELL_SIZE;
    if (Math.abs(x - colX) < halfRoad) {
      // Which vertical segment? row = floor(z / CELL_SIZE)
      const row = Math.floor(z / CELL_SIZE);
      if (row >= 0 && row < GRID_SIZE && this.vSegments[row]?.[nearestCol]) {
        return true;
      }
    }

    // Check intersection: near both a row and col grid line with any segment
    if (Math.abs(x - colX) < halfRoad && Math.abs(z - rowZ) < halfRoad) {
      if (this.countNodeConnections(nearestRow, nearestCol) > 0) {
        return true;
      }
    }

    return false;
  }
}
