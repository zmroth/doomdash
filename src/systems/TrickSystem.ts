import type { HUD } from '../ui/HUD.ts';

export interface TrickScore {
  name: string;
  points: number;
  multiplier: number;
}

export interface ActiveTrick {
  type: 'drift' | 'nearMiss' | 'jump' | 'combo';
  name: string;
  startTime: number;
  basePoints: number;
}

export class TrickSystem {
  private comboMultiplier = 1.0;
  private comboDecay = 0.0;
  private lastTrickTime = 0;
  private comboTimeout = 3.0; // seconds before combo decays
  
  private activeDrift = false;
  private driftStartTime = 0;
  private maxDriftAngle = 0;
  
  private trickHistory: { name: string; points: number; time: number }[] = [];
  private totalStylePoints = 0;
  private pendingTimeBonus = 0; // Accumulated time bonus to be applied
  
  // Near-miss tracking
  private nearMissCooldown = 0;
  
  // Jump/air tracking
  private airTime = 0;
  private wasInAir = false;
  private lastY = 0;

  constructor(private hud: HUD) {}

  update(dt: number, playerSpeed: number, driftAmount: number, playerX: number, playerY: number, playerZ: number): void {
    // Combo decay
    if (this.comboMultiplier > 1.0) {
      this.comboDecay += dt;
      if (this.comboDecay >= this.comboTimeout) {
        this.comboMultiplier = Math.max(1.0, this.comboMultiplier - 0.5);
        this.comboDecay = 0;
        if (this.comboMultiplier <= 1.0) {
          this.showTrickText('COMBO LOST!', '#ff4444');
        }
      }
    }

    // Near-miss cooldown
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown -= dt;
    }

    // Drift detection
    this.updateDrift(dt, playerSpeed, driftAmount);
    
    // Jump/air detection
    this.updateAirTime(dt, playerY);

    this.lastY = playerY;
  }

  private updateDrift(dt: number, speed: number, driftAmount: number): void {
    const isDrifting = driftAmount > 0.3 && speed > 5;
    
    if (isDrifting && !this.activeDrift) {
      // Start drift
      this.activeDrift = true;
      this.driftStartTime = performance.now();
      this.maxDriftAngle = driftAmount;
    } else if (isDrifting && this.activeDrift) {
      // Continue drift
      this.maxDriftAngle = Math.max(this.maxDriftAngle, driftAmount);
    } else if (!isDrifting && this.activeDrift) {
      // End drift
      this.endDrift();
    }
  }

  private endDrift(): void {
    if (!this.activeDrift) return;
    
    const duration = (performance.now() - this.driftStartTime) / 1000;
    
    // Calculate drift score
    let points = 0;
    let name = '';
    
    if (duration > 2.0 && this.maxDriftAngle > 0.6) {
      points = 500;
      name = 'INSANE DRIFT!';
    } else if (duration > 1.5 && this.maxDriftAngle > 0.5) {
      points = 300;
      name = 'CRAZY DRIFT!';
    } else if (duration > 1.0 && this.maxDriftAngle > 0.4) {
      points = 150;
      name = 'SUPER DRIFT!';
    } else if (duration > 0.5) {
      points = 50;
      name = 'DRIFT';
    }
    
    if (points > 0) {
      this.addTrick(name, points);
    }
    
    this.activeDrift = false;
    this.maxDriftAngle = 0;
  }

  private updateAirTime(dt: number, y: number): void {
    const inAir = y > 0.5; // Above ground
    
    if (inAir && !this.wasInAir) {
      // Start jump
      this.airTime = 0;
      this.wasInAir = true;
    } else if (inAir && this.wasInAir) {
      // Continue air time
      this.airTime += dt;
    } else if (!inAir && this.wasInAir) {
      // Landed
      this.endJump();
    }
  }

  private endJump(): void {
    if (this.airTime > 0.5) {
      let points = 0;
      let name = '';
      
      if (this.airTime > 2.0) {
        points = 800;
        name = 'INSANE AIR!!!';
      } else if (this.airTime > 1.5) {
        points = 500;
        name = 'HUGE AIR!!';
      } else if (this.airTime > 1.0) {
        points = 300;
        name = 'BIG AIR!';
      } else if (this.airTime > 0.5) {
        points = 100;
        name = 'AIR';
      }
      
      if (points > 0) {
        this.addTrick(name, points);
      }
    }
    
    this.wasInAir = false;
    this.airTime = 0;
  }

  // Called when near-miss happens
  onNearMiss(count: number): void {
    if (this.nearMissCooldown > 0) return;
    
    let points = 0;
    let name = '';
    
    if (count >= 3) {
      points = 1000;
      name = 'INSANE NEAR-MISS!!!';
    } else if (count >= 2) {
      points = 500;
      name = 'DOUBLE NEAR-MISS!!';
    } else {
      points = 200;
      name = 'NEAR-MISS!';
    }
    
    this.addTrick(name, points);
    this.nearMissCooldown = 2.0; // Don't spam
  }

  // Called on collision
  onCollision(): void {
    if (this.comboMultiplier > 1.0) {
      this.showTrickText('COMBO BROKEN!', '#ff4444');
      this.comboMultiplier = 1.0;
      this.comboDecay = 0;
    }
  }

  private addTrick(name: string, basePoints: number): void {
    const multipliedPoints = Math.floor(basePoints * this.comboMultiplier);
    this.totalStylePoints += multipliedPoints;
    
    // Accumulate time bonus (2 seconds per 100 trick points)
    const timeBonus = Math.floor(multipliedPoints / 50);
    this.pendingTimeBonus += timeBonus;
    
    // Build combo
    this.comboMultiplier = Math.min(5.0, this.comboMultiplier + 0.5);
    this.comboDecay = 0;
    
    this.trickHistory.push({
      name,
      points: multipliedPoints,
      time: performance.now(),
    });
    
    // Show trick text
    const color = this.getTrickColor(basePoints);
    const displayText = this.comboMultiplier > 1.0 
      ? `${name} x${this.comboMultiplier.toFixed(1)}!`
      : name;
    this.showTrickText(displayText, color);
    
    // Show combo text if high
    if (this.comboMultiplier >= 2.0) {
      setTimeout(() => {
        this.showTrickText(`${this.comboMultiplier.toFixed(1)}x COMBO!`, '#ff00ff');
      }, 300);
    }
    
    // Show time bonus notification for big tricks
    if (timeBonus >= 3) {
      setTimeout(() => {
        this.showTrickText(`+${timeBonus}s TIME BONUS!`, '#00e5ff');
      }, 600);
    }
  }

  private showTrickText(text: string, color: string): void {
    this.hud.showPopup(text, color);
  }

  private getTrickColor(points: number): string {
    if (points >= 500) return '#ff00ff'; // Purple for insane
    if (points >= 300) return '#ff8800'; // Orange for crazy
    if (points >= 150) return '#ffff00'; // Yellow for super
    return '#00ff66'; // Green for normal
  }

  getStylePoints(): number {
    return this.totalStylePoints;
  }

  getComboMultiplier(): number {
    return this.comboMultiplier;
  }

  getAndClearPendingTimeBonus(): number {
    const bonus = this.pendingTimeBonus;
    this.pendingTimeBonus = 0;
    return bonus;
  }

  // Call at end of delivery to get bonus
  getDeliveryBonus(): number {
    const bonus = Math.floor(this.totalStylePoints / 10);
    this.totalStylePoints = 0; // Reset for next delivery
    this.comboMultiplier = 1.0;
    return bonus;
  }

  reset(): void {
    this.comboMultiplier = 1.0;
    this.comboDecay = 0;
    this.totalStylePoints = 0;
    this.trickHistory = [];
    this.activeDrift = false;
    this.wasInAir = false;
    this.airTime = 0;
  }
}
