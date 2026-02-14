import * as THREE from 'three';
import type { CityData } from '../world/CityGenerator.ts';
import type { MountainData } from '../world/MountainLevelGenerator.ts';
import type { BeachData } from '../world/BeachLevelGenerator.ts';

export type LevelType = 'city' | 'beach' | 'mountain';
export type LevelProgress = 'locked' | 'available' | 'completed';

export interface LevelInfo {
  type: LevelType;
  name: string;
  description: string;
  unlockRequirement: number; // earnings needed to unlock
  progress: LevelProgress;
  highScore: number;
  bestEarnings: number;
  deliveriesCompleted: number;
  thumbnail: string; // CSS color or gradient for now
}

export interface LevelData {
  type: LevelType;
  data: CityData | MountainData | BeachData;
  fogColor: number;
  fogNear: number;
  fogFar: number;
}

const LEVELS: LevelInfo[] = [
  {
    type: 'city',
    name: 'Doom City',
    description: 'Urban deliveries through zombie-infested streets. Watch out for the rival driver.',
    unlockRequirement: 0,
    progress: 'available',
    highScore: 0,
    bestEarnings: 0,
    deliveriesCompleted: 0,
    thumbnail: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
  },
  {
    type: 'beach',
    name: 'Sunset Beach',
    description: 'Coastal deliveries with sandy roads and seagulls. Tourists become zombies too.',
    unlockRequirement: 500,
    progress: 'locked',
    highScore: 0,
    bestEarnings: 0,
    deliveriesCompleted: 0,
    thumbnail: 'linear-gradient(135deg, #f4a460 0%, #87ceeb 50%, #ff6b6b 100%)',
  },
  {
    type: 'mountain',
    name: 'Pine Peak',
    description: 'Mountain town deliveries through winding roads. Watch for falling rocks.',
    unlockRequirement: 1500,
    progress: 'locked',
    highScore: 0,
    bestEarnings: 0,
    deliveriesCompleted: 0,
    thumbnail: 'linear-gradient(135deg, #2d5016 0%, #4a6741 50%, #8fbc8f 100%)',
  },
];

const STORAGE_KEY = 'doomdash_levels';

export class LevelManager {
  private levels: LevelInfo[] = [];
  private currentLevel: LevelType = 'city';
  private totalEarnings = 0;

  constructor() {
    this.loadProgress();
  }

  private loadProgress(): void {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        this.totalEarnings = data.totalEarnings || 0;
        // Merge saved progress with default levels
        if (data.levels) {
          this.levels = LEVELS.map(defaultLevel => {
            const savedLevel = data.levels.find((l: LevelInfo) => l.type === defaultLevel.type);
            if (savedLevel) {
              return { ...defaultLevel, ...savedLevel };
            }
            return { ...defaultLevel };
          });
        } else {
          this.levels = LEVELS.map(l => ({ ...l }));
        }
      } else {
        this.levels = LEVELS.map(l => ({ ...l }));
      }
      this.updateUnlockStatus();
    } catch {
      this.levels = LEVELS.map(l => ({ ...l }));
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        totalEarnings: this.totalEarnings,
        levels: this.levels,
      }));
    } catch {
      // localStorage not available
    }
  }

  private updateUnlockStatus(): void {
    for (const level of this.levels) {
      if (level.progress === 'locked' && this.totalEarnings >= level.unlockRequirement) {
        level.progress = 'available';
      }
    }
  }

  getLevels(): LevelInfo[] {
    return this.levels.map(l => ({ ...l }));
  }

  getCurrentLevel(): LevelType {
    return this.currentLevel;
  }

  setCurrentLevel(type: LevelType): boolean {
    const level = this.levels.find(l => l.type === type);
    if (!level || level.progress === 'locked') {
      return false;
    }
    this.currentLevel = type;
    return true;
  }

  completeLevel(earnings: number, deliveries: number): void {
    const level = this.levels.find(l => l.type === this.currentLevel);
    if (!level) return;

    level.progress = 'completed';
    level.bestEarnings = Math.max(level.bestEarnings, earnings);
    level.deliveriesCompleted += deliveries;
    this.totalEarnings += earnings;

    // Check for unlocks
    this.updateUnlockStatus();
    this.saveProgress();
  }

  getTotalEarnings(): number {
    return this.totalEarnings;
  }

  isLevelAvailable(type: LevelType): boolean {
    const level = this.levels.find(l => l.type === type);
    return level ? level.progress !== 'locked' : false;
  }

  getNextLevel(): LevelType | null {
    const currentIndex = this.levels.findIndex(l => l.type === this.currentLevel);
    if (currentIndex < 0 || currentIndex >= this.levels.length - 1) return null;
    
    const nextLevel = this.levels[currentIndex + 1];
    return nextLevel.progress !== 'locked' ? nextLevel.type : null;
  }

  canProgress(): boolean {
    const level = this.levels.find(l => l.type === this.currentLevel);
    return level ? level.progress === 'completed' : false;
  }

  resetProgress(): void {
    this.levels = LEVELS.map(l => ({ ...l }));
    this.totalEarnings = 0;
    this.currentLevel = 'city';
    this.saveProgress();
  }
}
