// ── World ──
export const GRID_SIZE = 12;
export const CELL_SIZE = 40;
export const ROAD_WIDTH = 10;
export const WORLD_SIZE = GRID_SIZE * CELL_SIZE; // 480 units

// ── Buildings ──
export const MIN_BUILDING_HEIGHT = 20;
export const MAX_BUILDING_HEIGHT = 120;

// ── Restaurants ──
export const RESTAURANT_NAMES = [
  'In-N-Outbreak',
  'Burger Kill',
  'McDeads',
  'Taco Hell',
  "Doomino's Pizza",
] as const;

export const RESTAURANT_COLORS = [
  0xff3333, // red
  0xff8800, // orange
  0xffff00, // yellow
  0xff00ff, // magenta
  0x00ff88, // teal
];

// ── Car ──
export const ENGINE_POWER = 80;
export const BRAKE_POWER = 120;
export const STEER_SPEED = 2.5;
export const MAX_SPEED = 45;
export const DRAG_COEFFICIENT = 0.98;
export const CAR_WIDTH = 2.2;
export const CAR_LENGTH = 4.5;
export const CAR_HEIGHT = 1.8;

// ── Camera ──
export const CAMERA_DISTANCE = 10; // Closer to car
export const CAMERA_HEIGHT = 4; // Lower angle
export const CAMERA_LOOK_AHEAD = 8;
export const CAMERA_SMOOTHING = 0.06; // Slightly smoother

// ── Zombies ──
export const ZOMBIE_COUNT = 200; // More zombies for crowded atmosphere
export const ZOMBIE_WALK_SPEED = 5;
export const ZOMBIE_SPRINT_SPEED = 12;
export const ZOMBIE_SPRINT_DURATION = 2.5;
export const ZOMBIE_WAKE_THRESHOLD = 0.2;
export const ZOMBIE_ALERT_DELAY = 0.15;
export const ZOMBIE_CHASE_RANGE = 60;
export const ZOMBIE_CALM_TIME = 15;
export const ZOMBIE_ALERT_CALM_TIME = 8;
export const SWARM_KILL_COUNT = 3;
export const SWARM_KILL_RADIUS = 20;
export const CHAIN_REACTION_RADIUS = 12;
export const CHAIN_REACTION_DELAY = 0.15;

// ── Noise ──
export const MAX_NOISE_RADIUS = 30;
export const SPEED_NOISE_FACTOR = 0.5;
export const BRAKE_NOISE_FACTOR = 0.8;
export const COLLISION_NOISE = 1.0;
export const HORN_NOISE = 1.0;

// ── Delivery ──
export const STARTING_STARS = 3.0;
export const STAR_GAIN_MIN = 0.15;
export const STAR_GAIN_MAX = 0.25;
export const STAR_LOSS = 0.5;
export const DEACTIVATION_THRESHOLD = 3.0;
export const CONSECUTIVE_MISS_LIMIT = 2;
export const VIP_STAR_THRESHOLD = 5.0;
export const ORDER_ACCEPT_TIME = 10;

// Order tiers
export interface OrderTier {
  minStars: number;
  maxStars: number;
  time: number;
  minPay: number;
  maxPay: number;
  risk: string;
}

export const ORDER_TIERS: OrderTier[] = [
  { minStars: 1.0, maxStars: 3.5, time: 60, minPay: 15, maxPay: 25, risk: 'LOW' },
  { minStars: 3.5, maxStars: 4.0, time: 50, minPay: 25, maxPay: 40, risk: 'MEDIUM' },
  { minStars: 4.0, maxStars: 4.5, time: 40, minPay: 40, maxPay: 60, risk: 'HIGH' },
  { minStars: 4.5, maxStars: 5.0, time: 30, minPay: 60, maxPay: 100, risk: 'EXTREME' },
];

// ── Time Pressure ──
export const TIME_BONUS_FOR_TRICK = 2; // seconds per trick point
export const TIME_PENALTY_FOR_COLLISION = 5; // seconds lost on collision
export const TIME_LOW_THRESHOLD = 10; // seconds when "rush mode" kicks in

// ── Horde Events ──
export const HORDE_INTERVAL_MIN = 45; // seconds between horde events
export const HORDE_INTERVAL_MAX = 90;
export const HORDE_DURATION = 20; // seconds
export const HORDE_SPAWN_RATE = 3; // zombies per second during horde

// ── Rendering ──
export const RENDER_WIDTH = 960;
export const RENDER_HEIGHT = 540;
export const FOG_NEAR = 50;
export const FOG_FAR = 180;
export const FOG_COLOR = 0x0a0a1a; // Dark blue-black fog, not pitch black
export const FOG_DENSITY = 0.006;

// ── PS1 Visual Effects ──
export const PS1_VERTEX_SNAP_PRECISION = 0.05;
export const PS1_SCANLINE_INTENSITY = 0.15;
export const PS1_CURVATURE = 0.08;
export const PS1_VIGNETTE = 0.3;
export const PS1_DITHER_AMOUNT = 0.02;
export const PS1_COLOR_LEVELS = 31; // 15-bit color (32 levels per channel)

// ── Screen Shake ──
export const SHAKE_COLLISION_INTENSITY = 0.8;
export const SHAKE_LANDING_INTENSITY = 0.4;
export const SHAKE_DECAY = 0.92;

// ── Obstacles ──
export const OBSTACLE_DENSITY = 0.2;

// ── Rival ──
export const RIVAL_SPEED = 35;
export const RIVAL_NOISE = 0.9;

// ── Power-Ups ──
export type PowerUpType = 'SPEED_BOOST' | 'NOISE_DAMPENER' | 'REPAIR_KIT' | 'TIME_BONUS';

export const POWERUP_MAX_ACTIVE = 3;
export const POWERUP_SPAWN_INTERVAL = 15; // seconds
export const POWERUP_COLLECT_RADIUS = 3;
export const POWERUP_FLOAT_HEIGHT = 1.5;

interface PowerUpConfig {
  duration: number; // seconds, 0 for instant
  color: number;
  label: string;
}

export const POWERUP_CONFIGS: Record<PowerUpType, PowerUpConfig> = {
  SPEED_BOOST: { duration: 8, color: 0xffcc00, label: 'SPEED BOOST' },
  NOISE_DAMPENER: { duration: 10, color: 0x4488ff, label: 'STEALTH MODE' },
  REPAIR_KIT: { duration: 0, color: 0x00ff66, label: 'REPAIR KIT' },
  TIME_BONUS: { duration: 0, color: 0x00e5ff, label: '+15 SECONDS' },
};

// ── High Scores ──
export const HIGH_SCORE_KEY = 'doomdash_highscores';
export const MAX_HIGH_SCORES = 10;

export interface HighScoreEntry {
  name: string;
  score: number;
  date: string;
  deliveries: number;
}

// ── Streak System ──
export const STREAK_MULTIPLIERS = [1.0, 1.2, 1.5, 2.0, 2.5, 3.0];
export const STREAK_TIME_WINDOW = 30; // seconds to maintain streak

// ── Weather ──
export type WeatherType = 'CLEAR' | 'RAIN' | 'FOG';
export const WEATHER_CHANGE_INTERVAL = 60; // seconds
export const WEATHER_TRANSITION_TIME = 5; // seconds to transition
