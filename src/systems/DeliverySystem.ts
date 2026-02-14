import {
  STARTING_STARS,
  STAR_GAIN_MIN,
  STAR_GAIN_MAX,
  STAR_LOSS,
  DEACTIVATION_THRESHOLD,
  CONSECUTIVE_MISS_LIMIT,
  VIP_STAR_THRESHOLD,
  ORDER_TIERS,
  ORDER_ACCEPT_TIME,
  STREAK_MULTIPLIERS,
  STREAK_TIME_WINDOW,
  TIME_BONUS_FOR_TRICK,
  TIME_PENALTY_FOR_COLLISION,
  TIME_LOW_THRESHOLD,
} from '../config.ts';
import { distance2D, clamp, lerp } from '../utils/math.ts';
import type { CityData } from '../world/CityGenerator.ts';
import type { HUD } from '../ui/HUD.ts';

export type DeliveryState =
  | 'IDLE'
  | 'ORDER_SELECT'
  | 'PICKING_UP'
  | 'DELIVERING'
  | 'COMPLETE'
  | 'FAILED';

export interface Order {
  restaurantIndex: number;
  restaurantName: string;
  deliveryPointIndex: number;
  timeLimit: number;
  payout: number;
  risk: string;
  restaurantX: number;
  restaurantZ: number;
  deliveryX: number;
  deliveryZ: number;
}

export class DeliverySystem {
  private state: DeliveryState = 'IDLE';
  private stars = STARTING_STARS;
  private earnings = 0;
  private deliveriesCompleted = 0;
  private consecutiveMisses = 0;
  private deactivated = false;
  private vipComplete = false;

  // Streak system
  private streakCount = 0;
  private lastDeliveryTime = 0;
  private streakMultiplier = 1.0;

  private currentOrder: Order | null = null;
  private orderTimer = 0;
  private isVipOrder = false;
  private nextOrderDelay = 0; // dt-based timer to replace setTimeout

  constructor(
    private city: CityData,
    private hud: HUD
  ) {}

  startOrderSelection(): void {
    if (this.stars >= VIP_STAR_THRESHOLD) {
      // VIP order
      this.isVipOrder = true;
      const order = this.generateOrder(true);
      this.hud.showOrderSelect([order], (idx: number) => {
        this.acceptOrder(order);
      });
      this.state = 'ORDER_SELECT';
      return;
    }

    // Generate 2 orders
    const order1 = this.generateOrder(false);
    let order2 = this.generateOrder(false);
    // Ensure different restaurant
    let attempts = 0;
    while (order2.restaurantIndex === order1.restaurantIndex && attempts < 10) {
      order2 = this.generateOrder(false);
      attempts++;
    }

    this.hud.showOrderSelect([order1, order2], (idx: number) => {
      this.acceptOrder(idx === 0 ? order1 : order2);
    });
    this.state = 'ORDER_SELECT';
  }

  private generateOrder(isVip: boolean): Order {
    // Pick tier based on stars
    let tier = ORDER_TIERS[0];
    for (const t of ORDER_TIERS) {
      if (this.stars >= t.minStars && this.stars <= t.maxStars) {
        tier = t;
      }
    }

    if (isVip) {
      tier = ORDER_TIERS[ORDER_TIERS.length - 1];
    }

    const ri = Math.floor(Math.random() * this.city.restaurants.length);
    const restaurant = this.city.restaurants[ri];

    // Pick delivery point: randomly from top 3 farthest for variety
    const sortedDps = this.city.deliveryPoints
      .map((dp, i) => ({
        i,
        dist: distance2D(restaurant.x, restaurant.z, dp.x, dp.z),
      }))
      .sort((a, b) => b.dist - a.dist);

    const pickIdx = isVip ? 0 : Math.floor(Math.random() * Math.min(3, sortedDps.length));
    const dpi = sortedDps[pickIdx].i;
    const dp = this.city.deliveryPoints[dpi];

    const timeLimit = isVip ? 40 : tier.time;
    const payout = isVip
      ? 150
      : Math.floor(lerp(tier.minPay, tier.maxPay, Math.random()));

    return {
      restaurantIndex: ri,
      restaurantName: restaurant.name,
      deliveryPointIndex: dpi,
      timeLimit,
      payout,
      risk: isVip ? 'VIP' : tier.risk,
      restaurantX: restaurant.pickupX,
      restaurantZ: restaurant.pickupZ,
      deliveryX: dp.x,
      deliveryZ: dp.z,
    };
  }

  private acceptOrder(order: Order): void {
    this.currentOrder = order;
    this.orderTimer = order.timeLimit;
    this.state = 'PICKING_UP';
    this.hud.hideOrderSelect();
    this.hud.updateOrder(order, this.orderTimer, 'PICK UP', this.stars, this.earnings);
    this.hud.addNotification(`Order accepted! Head to ${order.restaurantName}`);
  }

  update(playerX: number, playerZ: number, dt: number): void {
    // Tick next-order delay timer (replaces setTimeout for game-state safety)
    if (this.nextOrderDelay > 0) {
      this.nextOrderDelay -= dt;
      if (this.nextOrderDelay <= 0) {
        // Transition FAILED → IDLE, then trigger next order
        if (this.state === 'FAILED') {
          this.state = 'IDLE';
        }
        if (this.state === 'IDLE' && !this.deactivated && !this.vipComplete) {
          this.startOrderSelection();
        }
      }
    }

    if (this.state === 'ORDER_SELECT' || this.state === 'IDLE' || this.state === 'FAILED') return;
    if (!this.currentOrder) return;

    this.orderTimer = Math.max(0, this.orderTimer - dt);

    if (this.state === 'PICKING_UP') {
      const dist = distance2D(
        playerX,
        playerZ,
        this.currentOrder.restaurantX,
        this.currentOrder.restaurantZ
      );

      this.hud.updateOrder(
        this.currentOrder,
        this.orderTimer,
        'PICK UP',
        this.stars,
        this.earnings,
        dist
      );

      const restaurant = this.city.restaurants[this.currentOrder.restaurantIndex];
      if (dist < restaurant.pickupRadius) {
        this.state = 'DELIVERING';
        this.hud.addNotification('Food picked up! Deliver it now!');
      }
    }

    if (this.state === 'DELIVERING') {
      const dist = distance2D(
        playerX,
        playerZ,
        this.currentOrder.deliveryX,
        this.currentOrder.deliveryZ
      );

      this.hud.updateOrder(
        this.currentOrder,
        this.orderTimer,
        'DELIVER',
        this.stars,
        this.earnings,
        dist
      );

      const dp = this.city.deliveryPoints[this.currentOrder.deliveryPointIndex];
      if (dist < dp.deliveryRadius) {
        this.completeDelivery();
        return;
      }
    }

    // Time ran out
    if (this.orderTimer <= 0) {
      this.failDelivery();
    }
  }

  private completeDelivery(): void {
    if (!this.currentOrder) return;

    const gain = lerp(STAR_GAIN_MIN, STAR_GAIN_MAX, Math.random());
    this.stars = clamp(this.stars + gain, 1.0, 5.0);

    // Update streak
    const now = Date.now();
    const timeSinceLast = (now - this.lastDeliveryTime) / 1000;

    if (timeSinceLast < STREAK_TIME_WINDOW || this.streakCount === 0) {
      this.streakCount++;
    } else {
      this.streakCount = 1;
    }
    this.lastDeliveryTime = now;

    // Calculate multiplier from streak
    const multiplierIndex = Math.min(this.streakCount - 1, STREAK_MULTIPLIERS.length - 1);
    this.streakMultiplier = STREAK_MULTIPLIERS[multiplierIndex];

    // Apply multiplier to payout
    const boostedPayout = Math.floor(this.currentOrder.payout * this.streakMultiplier);
    this.earnings += boostedPayout;
    this.deliveriesCompleted++;
    this.consecutiveMisses = 0;

    if (this.isVipOrder) {
      this.vipComplete = true;
      return;
    }

    // Build notification with streak info
    let notification = `Delivered! +$${boostedPayout}`;
    if (this.streakCount > 1) {
      notification += ` (${this.streakMultiplier}x streak!)`;
    }
    notification += ` | Rating: ${this.stars.toFixed(1)}`;

    this.hud.addNotification(notification);

    this.currentOrder = null;
    this.state = 'IDLE';
    this.nextOrderDelay = 2.0;
  }

  private failDelivery(): void {
    this.stars = clamp(this.stars - STAR_LOSS, 1.0, 5.0);
    this.consecutiveMisses++;
    this.streakCount = 0; // Reset streak on failure
    this.streakMultiplier = 1.0;

    this.hud.addNotification('Delivery failed. Customer was not pleased.', true);

    if (this.stars < DEACTIVATION_THRESHOLD && this.consecutiveMisses >= CONSECUTIVE_MISS_LIMIT) {
      this.deactivated = true;
      return;
    }

    this.currentOrder = null;
    this.state = 'FAILED'; // Set FAILED first so Game.ts can detect the transition for audio
    this.nextOrderDelay = 2.0; // total delay before next order (replaces nested setTimeout)
  }

  isDeactivated(): boolean {
    return this.deactivated;
  }

  isVipComplete(): boolean {
    return this.vipComplete;
  }

  getEarnings(): number {
    return this.earnings;
  }

  getStars(): number {
    return this.stars;
  }

  getDeliveriesCompleted(): number {
    return this.deliveriesCompleted;
  }

  getStreakCount(): number {
    return this.streakCount;
  }

  getStreakMultiplier(): number {
    return this.streakMultiplier;
  }

  getState(): DeliveryState {
    return this.state;
  }

  getCurrentTarget(): { x: number; z: number; phase: 'PICKING_UP' | 'DELIVERING' } | null {
    if (!this.currentOrder) return null;
    if (this.state === 'PICKING_UP') {
      return { x: this.currentOrder.restaurantX, z: this.currentOrder.restaurantZ, phase: 'PICKING_UP' };
    }
    if (this.state === 'DELIVERING') {
      return { x: this.currentOrder.deliveryX, z: this.currentOrder.deliveryZ, phase: 'DELIVERING' };
    }
    return null;
  }

  // Time pressure mechanics
  addTimeBonus(trickPoints: number): void {
    if (this.state !== 'PICKING_UP' && this.state !== 'DELIVERING') return;
    const bonus = Math.floor(trickPoints * TIME_BONUS_FOR_TRICK);
    this.orderTimer += bonus;
    if (bonus > 0) {
      this.hud.addNotification(`+${bonus}s STYLE BONUS!`);
    }
  }

  onCollisionPenalty(): void {
    if (this.state !== 'PICKING_UP' && this.state !== 'DELIVERING') return;
    this.orderTimer -= TIME_PENALTY_FOR_COLLISION;
    this.hud.addNotification(`-${TIME_PENALTY_FOR_COLLISION}s COLLISION!`, true);
  }

  isTimeLow(): boolean {
    return this.orderTimer <= TIME_LOW_THRESHOLD && (this.state === 'PICKING_UP' || this.state === 'DELIVERING');
  }

  getTimeRemaining(): number {
    return this.orderTimer;
  }
}
