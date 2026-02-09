import { WORLD_SIZE, CELL_SIZE, GRID_SIZE, ROAD_WIDTH } from '../config.ts';
import type { CityData } from '../world/CityGenerator.ts';
import type { Zombie } from '../entities/Zombie.ts';
import type { DeliverySystem } from '../systems/DeliverySystem.ts';

const MAP_SIZE = 220;
const VIEW_RADIUS = 120; // world units visible from center
const MAP_SCALE = MAP_SIZE / (VIEW_RADIUS * 2);

export class Minimap {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bgCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D;
  private time = 0;

  constructor(private city: CityData) {
    this.container = document.createElement('div');
    this.container.className = 'minimap';

    this.canvas = document.createElement('canvas');
    this.canvas.width = MAP_SIZE;
    this.canvas.height = MAP_SIZE;
    this.container.appendChild(this.canvas);

    document.getElementById('hud')!.appendChild(this.container);

    this.ctx = this.canvas.getContext('2d')!;

    // Pre-render static background at full world scale (we'll sample from it)
    const fullScale = 2; // px per world unit
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = WORLD_SIZE * fullScale;
    this.bgCanvas.height = WORLD_SIZE * fullScale;
    this.bgCtx = this.bgCanvas.getContext('2d')!;
    this.renderBackground(fullScale);
  }

  private renderBackground(scale: number): void {
    const ctx = this.bgCtx;
    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;

    // Dark ground
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(0, 0, w, h);

    // Roads - brighter so they're clearly visible
    ctx.fillStyle = '#2a2a3a';
    for (let i = 0; i <= GRID_SIZE; i++) {
      const roadW = ROAD_WIDTH * scale;
      // Horizontal roads
      const y = i * CELL_SIZE * scale;
      ctx.fillRect(0, y - roadW / 2, w, roadW);
      // Vertical roads
      const x = i * CELL_SIZE * scale;
      ctx.fillRect(x - roadW / 2, 0, roadW, h);
    }

    // Intersections - slightly brighter
    ctx.fillStyle = '#333348';
    for (let row = 0; row <= GRID_SIZE; row++) {
      for (let col = 0; col <= GRID_SIZE; col++) {
        const x = col * CELL_SIZE * scale;
        const y = row * CELL_SIZE * scale;
        const roadW = ROAD_WIDTH * scale;
        ctx.fillRect(x - roadW / 2, y - roadW / 2, roadW, roadW);
      }
    }

    // Buildings - solid dark blocks
    ctx.fillStyle = '#1a1a2a';
    for (const b of this.city.buildings) {
      const x = b.x * scale - (b.width * scale) / 2;
      const y = b.z * scale - (b.depth * scale) / 2;
      ctx.fillRect(x, y, b.width * scale, b.depth * scale);
    }

    // Building outlines for definition
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 0.5;
    for (const b of this.city.buildings) {
      const x = b.x * scale - (b.width * scale) / 2;
      const y = b.z * scale - (b.depth * scale) / 2;
      ctx.strokeRect(x, y, b.width * scale, b.depth * scale);
    }

    // Restaurants - colored squares
    for (const r of this.city.restaurants) {
      ctx.fillStyle = '#' + r.color.toString(16).padStart(6, '0');
      const size = 6;
      ctx.fillRect(r.x * scale - size / 2, r.z * scale - size / 2, size, size);
    }

    // Delivery points - blue diamonds
    ctx.fillStyle = '#4488ff';
    for (const dp of this.city.deliveryPoints) {
      const x = dp.buildingX * scale;
      const y = dp.buildingZ * scale;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
  }

  update(
    playerX: number,
    playerZ: number,
    playerRot: number,
    zombies: Zombie[],
    deliverySystem: DeliverySystem
  ): void {
    this.time += 0.016;
    const ctx = this.ctx;

    // Clear
    ctx.fillStyle = '#0a0a18';
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

    // Sample the pre-rendered background centered on the player
    const fullScale = 2;
    const srcX = playerX * fullScale - (VIEW_RADIUS * fullScale);
    const srcY = playerZ * fullScale - (VIEW_RADIUS * fullScale);
    const srcW = VIEW_RADIUS * 2 * fullScale;
    const srcH = VIEW_RADIUS * 2 * fullScale;

    ctx.drawImage(
      this.bgCanvas,
      srcX, srcY, srcW, srcH,
      0, 0, MAP_SIZE, MAP_SIZE
    );

    // Helper: world to map coords (relative to player center)
    const toMapX = (wx: number) => (wx - playerX + VIEW_RADIUS) * MAP_SCALE;
    const toMapY = (wz: number) => (wz - playerZ + VIEW_RADIUS) * MAP_SCALE;

    // Dormant zombies - dim dots so player can plan routes
    ctx.fillStyle = 'rgba(255, 100, 100, 0.25)';
    for (const z of zombies) {
      if (z.isActive()) continue;
      const mx = toMapX(z.x);
      const my = toMapY(z.z);
      if (mx < 0 || mx > MAP_SIZE || my < 0 || my > MAP_SIZE) continue;
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }

    // Active zombies - bright red dots
    ctx.fillStyle = '#ff3333';
    for (const z of zombies) {
      if (!z.isActive()) continue;
      const mx = toMapX(z.x);
      const my = toMapY(z.z);
      if (mx < -5 || mx > MAP_SIZE + 5 || my < -5 || my > MAP_SIZE + 5) continue;
      ctx.beginPath();
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Destination marker - pulsing
    const target = deliverySystem.getCurrentTarget();
    if (target) {
      const tx = toMapX(target.x);
      const ty = toMapY(target.z);

      const pulse = Math.sin(this.time * 5) * 0.3 + 0.7;
      const isPickup = target.phase === 'PICKING_UP';
      const color = isPickup ? '#00ff66' : '#ff8800';

      // Draw line from center to target
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(MAP_SIZE / 2, MAP_SIZE / 2);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // Target marker
      ctx.fillStyle = color;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(tx, ty, 5, 0, Math.PI * 2);
      ctx.fill();

      // Outer ring
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 5 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // If target is off-screen, draw arrow at edge pointing toward it
      if (tx < 0 || tx > MAP_SIZE || ty < 0 || ty > MAP_SIZE) {
        const angle = Math.atan2(ty - MAP_SIZE / 2, tx - MAP_SIZE / 2);
        const edgeX = MAP_SIZE / 2 + Math.cos(angle) * (MAP_SIZE / 2 - 12);
        const edgeY = MAP_SIZE / 2 + Math.sin(angle) * (MAP_SIZE / 2 - 12);

        ctx.save();
        ctx.translate(edgeX, edgeY);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }

    // Player - always centered, green triangle pointing in driving direction
    const cx = MAP_SIZE / 2;
    const cy = MAP_SIZE / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(playerRot);
    ctx.fillStyle = '#00ff00';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(-4, 4);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Player pulse ring
    const playerPulse = Math.sin(this.time * 4) * 0.3 + 0.7;
    ctx.strokeStyle = `rgba(0, 255, 0, ${playerPulse * 0.5})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.stroke();

    // Border overlay - round the edges
    ctx.strokeStyle = '#0f04';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, MAP_SIZE - 2, MAP_SIZE - 2);
  }

  dispose(): void {
    this.container.remove();
  }
}
