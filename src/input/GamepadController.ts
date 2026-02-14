/**
 * Gamepad controller support using the Web Gamepad API
 * Supports Xbox, PlayStation, and generic USB controllers
 */

export interface GamepadState {
  // Analog sticks
  leftStickX: number;  // -1 to 1, horizontal
  leftStickY: number;  // -1 to 1, vertical
  rightStickX: number; // -1 to 1, horizontal (camera)
  rightStickY: number; // -1 to 1, vertical (camera)
  
  // Triggers (0 to 1)
  leftTrigger: number;  // Brake
  rightTrigger: number; // Accelerate
  
  // Buttons
  a: boolean;      // Accept/Accelerate (Xbox A, PS X)
  b: boolean;      // Back/Brake (Xbox B, PS Circle)
  x: boolean;      // Handbrake (Xbox X, PS Square)
  y: boolean;      // Horn (Xbox Y, PS Triangle)
  lb: boolean;     // Left bumper
  rb: boolean;     // Right bumper
  start: boolean;  // Pause/Menu
  select: boolean; // Back/Select
  
  // D-pad
  dpadUp: boolean;
  dpadDown: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
}

export class GamepadController {
  private gamepadIndex: number | null = null;
  private deadzone = 0.15;
  private lastState: GamepadState | null = null;
  private vibrationSupported = false;
  
  // Callbacks for rumble
  private rumbleIntensity = 0;
  private rumbleDuration = 0;

  constructor() {
    this.setupEventListeners();
  }

  private setupEventListeners(): void {
    window.addEventListener('gamepadconnected', (e: GamepadEvent) => {
      console.log('Gamepad connected:', e.gamepad.id);
      this.gamepadIndex = e.gamepad.index;
      this.vibrationSupported = 'vibrationActuator' in e.gamepad || 
                               ('hapticActuators' in e.gamepad && (e.gamepad as any).hapticActuators.length > 0);
    });

    window.addEventListener('gamepaddisconnected', (e: GamepadEvent) => {
      console.log('Gamepad disconnected:', e.gamepad.id);
      if (this.gamepadIndex === e.gamepad.index) {
        this.gamepadIndex = null;
      }
    });
  }

  isConnected(): boolean {
    return this.gamepadIndex !== null;
  }

  getControllerName(): string | null {
    if (this.gamepadIndex === null) return null;
    const gamepad = navigator.getGamepads()[this.gamepadIndex];
    return gamepad ? gamepad.id : null;
  }

  /**
   * Poll the gamepad for current state
   * Call this every frame in your game loop
   */
  poll(): GamepadState | null {
    if (this.gamepadIndex === null) {
      // Try to find a connected gamepad
      const gamepads = navigator.getGamepads();
      for (let i = 0; i < gamepads.length; i++) {
        if (gamepads[i]) {
          this.gamepadIndex = i;
          break;
        }
      }
      if (this.gamepadIndex === null) return null;
    }

    const gamepad = navigator.getGamepads()[this.gamepadIndex];
    if (!gamepad) {
      this.gamepadIndex = null;
      return null;
    }

    const state = this.parseGamepadState(gamepad);
    this.lastState = state;
    
    // Handle vibration
    this.updateRumble(gamepad);
    
    return state;
  }

  private parseGamepadState(gamepad: Gamepad): GamepadState {
    // Standard mapping (most modern controllers)
    // Index 0: Left stick X
    // Index 1: Left stick Y
    // Index 2: Right stick X
    // Index 3: Right stick Y
    // Index 4: Left trigger (PS) or Right stick Y (Xbox sometimes)
    // Index 5: Right trigger (PS) or something else
    // Buttons are more consistent
    
    const applyDeadzone = (value: number): number => {
      if (Math.abs(value) < this.deadzone) return 0;
      // Rescale after deadzone
      const sign = Math.sign(value);
      return sign * (Math.abs(value) - this.deadzone) / (1 - this.deadzone);
    };

    // Try to detect controller type for better mapping
    const isXbox = gamepad.id.toLowerCase().includes('xbox');
    const isPlayStation = gamepad.id.toLowerCase().includes('playstation') || 
                          gamepad.id.toLowerCase().includes('dualshock') ||
                          gamepad.id.toLowerCase().includes('dualsense');

    let leftStickX = 0, leftStickY = 0;
    let rightStickX = 0, rightStickY = 0;
    let leftTrigger = 0, rightTrigger = 0;

    if (gamepad.axes.length >= 4) {
      leftStickX = applyDeadzone(gamepad.axes[0]);
      leftStickY = applyDeadzone(gamepad.axes[1]);
      rightStickX = applyDeadzone(gamepad.axes[2]);
      rightStickY = applyDeadzone(gamepad.axes[3]);
    }

    // Triggers - different controllers map these differently
    if (gamepad.buttons.length >= 6) {
      // Standard layout: buttons[6] = left trigger, buttons[7] = right trigger
      leftTrigger = gamepad.buttons[6]?.value ?? 0;
      rightTrigger = gamepad.buttons[7]?.value ?? 0;
    }

    // Button mapping
    const buttons = gamepad.buttons;
    
    return {
      leftStickX,
      leftStickY,
      rightStickX,
      rightStickY,
      leftTrigger,
      rightTrigger,
      
      // Face buttons (A/B/X/Y on Xbox, X/Circle/Square/Triangle on PS)
      a: buttons[0]?.pressed ?? false,
      b: buttons[1]?.pressed ?? false,
      x: buttons[2]?.pressed ?? false,
      y: buttons[3]?.pressed ?? false,
      
      // Bumpers
      lb: buttons[4]?.pressed ?? false,
      rb: buttons[5]?.pressed ?? false,
      
      // Special buttons
      start: buttons[9]?.pressed ?? false,
      select: buttons[8]?.pressed ?? false,
      
      // D-pad (axes 6-7 or buttons 12-15)
      dpadUp: buttons[12]?.pressed ?? false,
      dpadDown: buttons[13]?.pressed ?? false,
      dpadLeft: buttons[14]?.pressed ?? false,
      dpadRight: buttons[15]?.pressed ?? false,
    };
  }

  /**
   * Get steering input (-1 to 1)
   * Left stick X axis
   */
  getSteering(): number {
    if (!this.lastState) return 0;
    return this.lastState.leftStickX;
  }

  /**
   * Get acceleration input (0 to 1)
   * Right trigger
   */
  getAcceleration(): number {
    if (!this.lastState) return 0;
    return this.lastState.rightTrigger;
  }

  /**
   * Get brake input (0 to 1)
   * Left trigger
   */
  getBrake(): number {
    if (!this.lastState) return 0;
    return this.lastState.leftTrigger;
  }

  /**
   * Check if handbrake is active
   * X button (Xbox) / Square (PS)
   */
  isHandbrake(): boolean {
    if (!this.lastState) return false;
    return this.lastState.x;
  }

  /**
   * Check if horn is active
   * Y button (Xbox) / Triangle (PS)
   */
  isHorn(): boolean {
    if (!this.lastState) return false;
    return this.lastState.y;
  }

  /**
   * Check if accept/action button pressed
   * A button (Xbox) / X (PS)
   */
  isActionPressed(): boolean {
    if (!this.lastState) return false;
    return this.lastState.a;
  }

  /**
   * Check if back/cancel button pressed
   * B button (Xbox) / Circle (PS)
   */
  isBackPressed(): boolean {
    if (!this.lastState) return false;
    return this.lastState.b;
  }

  /**
   * Trigger controller vibration/rumble
   * @param intensity 0-1 strength
   * @param duration milliseconds
   */
  rumble(intensity: number, duration: number): void {
    if (!this.vibrationSupported) return;
    this.rumbleIntensity = Math.min(1, Math.max(0, intensity));
    this.rumbleDuration = duration;
  }

  private updateRumble(gamepad: Gamepad): void {
    if (this.rumbleDuration <= 0 || !this.vibrationSupported) return;
    
    this.rumbleDuration -= 16; // Approximate frame time
    
    try {
      // Chrome/Edge vibration API
      if ('vibrationActuator' in gamepad) {
        (gamepad as any).vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: Math.min(16, this.rumbleDuration),
          weakMagnitude: this.rumbleIntensity * 0.5,
          strongMagnitude: this.rumbleIntensity,
        });
      }
      // Firefox legacy API
      else if ('hapticActuators' in gamepad && (gamepad as any).hapticActuators.length > 0) {
        (gamepad as any).hapticActuators[0].pulse(this.rumbleIntensity, Math.min(16, this.rumbleDuration));
      }
    } catch (e) {
      // Vibration failed, disable it
      this.vibrationSupported = false;
    }
  }

  /**
   * Show a simple on-screen indicator of controller status
   * Returns HTML string for HUD
   */
  getStatusHTML(): string {
    if (!this.isConnected()) {
      return '<div class="controller-status">🎮 No Controller</div>';
    }
    
    const name = this.getControllerName();
    const shortName = name ? name.split('(')[0].trim().substring(0, 20) : 'Unknown';
    
    return `<div class="controller-status connected">🎮 ${shortName}</div>`;
  }
}

// Singleton instance
export const gamepadController = new GamepadController();
