import * as THREE from 'three';
import { WEATHER_CHANGE_INTERVAL, WEATHER_TRANSITION_TIME, type WeatherType, FOG_COLOR, FOG_FAR, FOG_NEAR } from '../config.ts';

interface WeatherState {
  type: WeatherType;
  intensity: number; // 0-1
  transitionProgress: number;
}

export class WeatherSystem {
  private currentWeather: WeatherState = {
    type: 'CLEAR',
    intensity: 1,
    transitionProgress: 1,
  };

  private targetWeather: WeatherType = 'CLEAR';
  private weatherTimer = 0;
  private transitionTime = 0;
  private rainEnabled = false;
  private fogEnabled = false;

  // References to scene objects that need updating
  private scene: THREE.Scene;
  private fog: THREE.Fog;

  constructor(scene: THREE.Scene, fog: THREE.Fog) {
    this.scene = scene;
    this.fog = fog;
  }

  update(dt: number): void {
    // Weather change timer
    this.weatherTimer += dt;
    if (this.weatherTimer >= WEATHER_CHANGE_INTERVAL) {
      this.changeWeather();
      this.weatherTimer = 0;
    }

    // Handle transitions
    if (this.currentWeather.type !== this.targetWeather) {
      this.transitionTime += dt;
      const progress = Math.min(this.transitionTime / WEATHER_TRANSITION_TIME, 1);

      if (progress >= 1) {
        this.currentWeather.type = this.targetWeather;
        this.currentWeather.transitionProgress = 1;
        this.transitionTime = 0;
      } else {
        this.currentWeather.transitionProgress = progress;
      }

      this.updateFog();
    }
  }

  private changeWeather(): void {
    const weathers: WeatherType[] = ['CLEAR', 'RAIN', 'FOG'];
    // Don't pick same weather
    let newWeather = this.currentWeather.type;
    while (newWeather === this.currentWeather.type) {
      newWeather = weathers[Math.floor(Math.random() * weathers.length)];
    }
    this.targetWeather = newWeather;
    this.transitionTime = 0;
  }

  private updateFog(): void {
    const progress = this.currentWeather.transitionProgress;

    switch (this.targetWeather) {
      case 'CLEAR':
        this.fog.near = FOG_NEAR + (1 - progress) * 40;
        this.fog.far = FOG_FAR + (1 - progress) * 100;
        break;
      case 'FOG':
        this.fog.near = FOG_NEAR - progress * 30;
        this.fog.far = FOG_FAR - progress * 80;
        break;
      case 'RAIN':
        this.fog.near = FOG_NEAR - progress * 20;
        this.fog.far = FOG_FAR - progress * 50;
        break;
    }
  }

  getCurrentWeather(): WeatherType {
    return this.currentWeather.type;
  }

  getWeatherDisplayName(): string {
    switch (this.currentWeather.type) {
      case 'CLEAR': return 'CLEAR';
      case 'RAIN': return 'HEAVY RAIN';
      case 'FOG': return 'FOGGY';
      default: return 'CLEAR';
    }
  }

  isRaining(): boolean {
    return this.currentWeather.type === 'RAIN';
  }

  isFoggy(): boolean {
    return this.currentWeather.type === 'FOG';
  }

  // Get intensity for effects like rain particles
  getIntensity(): number {
    return this.currentWeather.type === 'CLEAR' ? 0 : this.currentWeather.transitionProgress;
  }

  // Force specific weather (for testing)
  setWeather(type: WeatherType): void {
    this.targetWeather = type;
    this.transitionTime = 0;
  }
}
