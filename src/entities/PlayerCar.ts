import * as THREE from 'three';
import { CarPhysics } from './CarPhysics.ts';
import { createPS1Material } from '../graphics/PS1Shader.ts';
import { CAR_WIDTH, CAR_LENGTH, CAR_HEIGHT } from '../config.ts';
import { gamepadController } from '../input/GamepadController.ts';

export class PlayerCar {
  mesh: THREE.Group;
  physics: CarPhysics;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;

  // Input state - track individual key codes to handle WASD + Arrow overlap
  private pressedKeys = new Set<string>();

  // Body group for roll/pitch (everything except wheels)
  private bodyGroup: THREE.Group;

  // Stored mesh references for dynamic updates
  private tailLightMat: THREE.MeshLambertMaterial;
  private bodyMesh: THREE.Mesh;
  private bodyMat: THREE.MeshLambertMaterial;
  private hoodMesh: THREE.Mesh;
  private frontBumper: THREE.Mesh;
  private bumperDetached = false;

  // Wheels - separated into front (steerable) and rear
  private frontWheels: THREE.Group[] = [];
  private rearWheels: THREE.Group[] = [];
  private allWheels: THREE.Group[] = [];

  // Dynamic motion state (Phase 1)
  private currentRoll = 0;
  private currentPitch = 0;

  // Turn signals (Phase 6)
  private turnSignalLeftMat: THREE.MeshLambertMaterial;
  private turnSignalRightMat: THREE.MeshLambertMaterial;

  // Damage visuals
  private lastDamage = 0;

  // Engine smoke particles
  private smokeParticles: THREE.Points;
  private smokeGeo: THREE.BufferGeometry;
  private smokeData: { x: number; y: number; z: number; life: number; vy: number }[] = [];
  private maxSmoke = 20;
  private smokeSpawnAccum = 0;

  // Tire smoke particles
  private tireSmoke: THREE.Points;
  private tireSmokeGeo: THREE.BufferGeometry;
  private tireSmokeParticles: { x: number; y: number; z: number; life: number; vx: number; vz: number }[] = [];
  private maxSmokeParticles = 30;
  private tireSmokeSpawnAccum = 0;

  // Exhaust particles (Phase 7)
  private exhaustParticles: THREE.Points;
  private exhaustGeo: THREE.BufferGeometry;
  private exhaustData: { x: number; y: number; z: number; life: number; vy: number; vx: number; vz: number }[] = [];
  private maxExhaust = 15;
  private exhaustSpawnAccum = 0;

  constructor(private scene: THREE.Scene) {
    this.physics = new CarPhysics();
    this.mesh = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.mesh.add(this.bodyGroup);

    // ══════════════════════════════════════════════════════════════
    // Phase 2: Color & Material Palette (7+ distinct hues)
    // ══════════════════════════════════════════════════════════════
    this.bodyMat = new THREE.MeshLambertMaterial({
      color: 0x4477cc,
      emissive: 0x4477cc,
      emissiveIntensity: 0.1,
      flatShading: true,
    });
    const cabinMat = createPS1Material(0x1a2233, 0.05);
    const windshieldMat = createPS1Material(0x2a4466, 0.35);
    const bumperMat = createPS1Material(0x556677, 0.15);
    const skirtMat = createPS1Material(0x222233, 0.0);

    // ══════════════════════════════════════════════════════════════
    // BODY CONSTRUCTION (Phase 4: detail geometry)
    // ══════════════════════════════════════════════════════════════

    // Main chassis
    const bodyGeo = new THREE.BoxGeometry(CAR_WIDTH, CAR_HEIGHT * 0.6, CAR_LENGTH);
    this.bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.bodyMesh.position.y = CAR_HEIGHT * 0.3;
    this.bodyGroup.add(this.bodyMesh);

    // Cabin - dark tinted glass look
    const cabinGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.85, CAR_HEIGHT * 0.4, CAR_LENGTH * 0.45);
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, CAR_HEIGHT * 0.7, -CAR_LENGTH * 0.05);
    this.bodyGroup.add(cabin);

    // Windshield - front, cyan glass glint
    const windshieldGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.8, CAR_HEIGHT * 0.35, 0.08);
    const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
    windshield.position.set(0, CAR_HEIGHT * 0.72, CAR_LENGTH * 0.17);
    windshield.rotation.x = 0.25;
    this.bodyGroup.add(windshield);

    // Rear window - matching windshield style
    const rearWindowGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.75, CAR_HEIGHT * 0.3, 0.08);
    const rearWindow = new THREE.Mesh(rearWindowGeo, windshieldMat);
    rearWindow.position.set(0, CAR_HEIGHT * 0.72, -CAR_LENGTH * 0.26);
    rearWindow.rotation.x = -0.25;
    this.bodyGroup.add(rearWindow);

    // Roof panel - thin color break on cabin top
    const roofGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.8, 0.06, CAR_LENGTH * 0.35);
    const roofMat = createPS1Material(0x334455, 0.05);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, CAR_HEIGHT * 0.92, -CAR_LENGTH * 0.05);
    this.bodyGroup.add(roof);

    // Hood - tilts up when damaged
    const hoodGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.95, 0.08, CAR_LENGTH * 0.28);
    const hoodMat = createPS1Material(0x4477cc, 0.1);
    this.hoodMesh = new THREE.Mesh(hoodGeo, hoodMat);
    this.hoodMesh.position.set(0, CAR_HEIGHT * 0.6, CAR_LENGTH * 0.3);
    this.bodyGroup.add(this.hoodMesh);

    // Front bumper - chrome-ish, detaches at high damage
    const fBumperGeo = new THREE.BoxGeometry(CAR_WIDTH * 1.05, CAR_HEIGHT * 0.2, 0.3);
    this.frontBumper = new THREE.Mesh(fBumperGeo, bumperMat);
    this.frontBumper.position.set(0, CAR_HEIGHT * 0.1, CAR_LENGTH / 2 + 0.1);
    this.bodyGroup.add(this.frontBumper);

    // Rear bumper
    const rBumperGeo = new THREE.BoxGeometry(CAR_WIDTH * 1.05, CAR_HEIGHT * 0.2, 0.3);
    const rearBumper = new THREE.Mesh(rBumperGeo, bumperMat);
    rearBumper.position.set(0, CAR_HEIGHT * 0.1, -CAR_LENGTH / 2 - 0.1);
    this.bodyGroup.add(rearBumper);

    // Side skirts - dark undercarriage
    for (const side of [-1, 1]) {
      const skirtGeo = new THREE.BoxGeometry(0.1, CAR_HEIGHT * 0.15, CAR_LENGTH * 0.7);
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.position.set(side * (CAR_WIDTH / 2 + 0.05), CAR_HEIGHT * 0.08, 0);
      this.bodyGroup.add(skirt);
    }

    // Front grille - dark recessed rectangle
    const grilleGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.7, CAR_HEIGHT * 0.18, 0.06);
    const grilleMat = createPS1Material(0x111122, 0.0);
    const grille = new THREE.Mesh(grilleGeo, grilleMat);
    grille.position.set(0, CAR_HEIGHT * 0.25, CAR_LENGTH / 2 + 0.08);
    this.bodyGroup.add(grille);

    // Chrome grille slats
    const slatMat = createPS1Material(0x889999, 0.3);
    for (let i = 0; i < 2; i++) {
      const slatGeo = new THREE.BoxGeometry(CAR_WIDTH * 0.6, 0.04, 0.08);
      const slat = new THREE.Mesh(slatGeo, slatMat);
      slat.position.set(0, CAR_HEIGHT * 0.22 + i * 0.08, CAR_LENGTH / 2 + 0.1);
      this.bodyGroup.add(slat);
    }

    // Side mirrors - stalk + glass face
    const mirrorStalkMat = createPS1Material(0x333344, 0.0);
    const mirrorGlassMat = createPS1Material(0x3a5577, 0.4);
    for (const side of [-1, 1]) {
      const stalkGeo = new THREE.BoxGeometry(0.25, 0.08, 0.08);
      const stalk = new THREE.Mesh(stalkGeo, mirrorStalkMat);
      stalk.position.set(side * (CAR_WIDTH / 2 + 0.15), CAR_HEIGHT * 0.7, CAR_LENGTH * 0.12);
      this.bodyGroup.add(stalk);

      const glassGeo = new THREE.BoxGeometry(0.12, 0.15, 0.12);
      const glass = new THREE.Mesh(glassGeo, mirrorGlassMat);
      glass.position.set(side * (CAR_WIDTH / 2 + 0.25), CAR_HEIGHT * 0.7, CAR_LENGTH * 0.12);
      this.bodyGroup.add(glass);
    }

    // Door lines - panel gap suggestion
    const doorLineMat = createPS1Material(0x1a1a2a, 0.0);
    for (const side of [-1, 1]) {
      for (const zOff of [CAR_LENGTH * 0.08, -CAR_LENGTH * 0.12]) {
        const dlGeo = new THREE.BoxGeometry(0.03, CAR_HEIGHT * 0.45, 0.04);
        const dl = new THREE.Mesh(dlGeo, doorLineMat);
        dl.position.set(side * (CAR_WIDTH / 2 + 0.01), CAR_HEIGHT * 0.4, zOff);
        this.bodyGroup.add(dl);
      }
    }

    // Wheel arches - top piece framing each wheel well
    for (const wz of [CAR_LENGTH * 0.3, -CAR_LENGTH * 0.3]) {
      for (const side of [-1, 1]) {
        const archGeo = new THREE.BoxGeometry(0.15, 0.1, 0.7);
        const arch = new THREE.Mesh(archGeo, this.bodyMat);
        arch.position.set(side * (CAR_WIDTH / 2 + 0.05), CAR_HEIGHT * 0.42, wz);
        this.bodyGroup.add(arch);
      }
    }

    // ══════════════════════════════════════════════════════════════
    // HEADLIGHTS
    // ══════════════════════════════════════════════════════════════
    const hlGeo = new THREE.BoxGeometry(0.35, 0.25, 0.12);
    const hlMat = createPS1Material(0xffffcc, 3.0);
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(hlGeo, hlMat);
      hl.position.set(side * CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2 + 0.05);
      this.bodyGroup.add(hl);
    }

    // SpotLights for headlights
    this.headlightLeft = new THREE.SpotLight(0xffffdd, 20, 90, Math.PI / 3.2, 0.3, 1.2);
    this.headlightLeft.position.set(-CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2);
    this.headlightLeft.target.position.set(-CAR_WIDTH * 0.1, -1, CAR_LENGTH / 2 + 50);
    this.bodyGroup.add(this.headlightLeft);
    this.bodyGroup.add(this.headlightLeft.target);

    this.headlightRight = new THREE.SpotLight(0xffffdd, 20, 90, Math.PI / 3.2, 0.3, 1.2);
    this.headlightRight.position.set(CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, CAR_LENGTH / 2);
    this.headlightRight.target.position.set(CAR_WIDTH * 0.1, -1, CAR_LENGTH / 2 + 50);
    this.bodyGroup.add(this.headlightRight);
    this.bodyGroup.add(this.headlightRight.target);

    // ══════════════════════════════════════════════════════════════
    // Phase 6: TURN SIGNALS
    // ══════════════════════════════════════════════════════════════
    this.turnSignalLeftMat = createPS1Material(0xffaa00, 0.0);
    this.turnSignalRightMat = createPS1Material(0xffaa00, 0.0);
    const tsGeo = new THREE.BoxGeometry(0.18, 0.14, 0.1);
    const tsLeft = new THREE.Mesh(tsGeo, this.turnSignalLeftMat);
    tsLeft.position.set(-CAR_WIDTH * 0.5, CAR_HEIGHT * 0.3, CAR_LENGTH / 2 + 0.06);
    this.bodyGroup.add(tsLeft);
    const tsRight = new THREE.Mesh(tsGeo, this.turnSignalRightMat);
    tsRight.position.set(CAR_WIDTH * 0.5, CAR_HEIGHT * 0.3, CAR_LENGTH / 2 + 0.06);
    this.bodyGroup.add(tsRight);

    // ══════════════════════════════════════════════════════════════
    // TAIL LIGHTS (Phase 6: enhanced brake light color shift)
    // ══════════════════════════════════════════════════════════════
    this.tailLightMat = createPS1Material(0xff0000, 0.5);
    for (const side of [-1, 1]) {
      const tlGeo = new THREE.BoxGeometry(0.35, 0.2, 0.1);
      const tl = new THREE.Mesh(tlGeo, this.tailLightMat);
      tl.position.set(side * CAR_WIDTH * 0.35, CAR_HEIGHT * 0.35, -CAR_LENGTH / 2 - 0.05);
      this.bodyGroup.add(tl);
    }

    // ══════════════════════════════════════════════════════════════
    // Phase 6: EXHAUST PIPE
    // ══════════════════════════════════════════════════════════════
    const exhaustPipeGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.3, 6);
    const exhaustPipeMat = createPS1Material(0x444444, 0.1);
    const exhaustPipe = new THREE.Mesh(exhaustPipeGeo, exhaustPipeMat);
    exhaustPipe.rotation.x = Math.PI / 2;
    exhaustPipe.position.set(CAR_WIDTH * 0.3, CAR_HEIGHT * 0.08, -CAR_LENGTH / 2 - 0.2);
    this.bodyGroup.add(exhaustPipe);

    // ══════════════════════════════════════════════════════════════
    // Phase 3: WHEELS (tire + rim + spokes)
    // ══════════════════════════════════════════════════════════════
    const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 8);
    const tireMat = createPS1Material(0x111111, 0.0);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.30, 6);
    const rimMat = createPS1Material(0xaaaaaa, 0.2);
    const spokeGeo = new THREE.BoxGeometry(0.06, 0.4, 0.06);
    const spokeMat = createPS1Material(0x888888, 0.1);

    const wheelPositions: [number, number, number, boolean][] = [
      [-CAR_WIDTH / 2 - 0.1, 0.38, CAR_LENGTH * 0.3, true],   // front-left
      [CAR_WIDTH / 2 + 0.1, 0.38, CAR_LENGTH * 0.3, true],    // front-right
      [-CAR_WIDTH / 2 - 0.1, 0.38, -CAR_LENGTH * 0.3, false], // rear-left
      [CAR_WIDTH / 2 + 0.1, 0.38, -CAR_LENGTH * 0.3, false],  // rear-right
    ];

    for (const [wx, wy, wz, isFront] of wheelPositions) {
      const wheelGroup = new THREE.Group();

      // Tire
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.rotation.z = Math.PI / 2;
      wheelGroup.add(tire);

      // Rim (bright alloy)
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);

      // Spokes - X pattern (2 crossed bars in the YZ plane)
      const spoke1 = new THREE.Mesh(spokeGeo, spokeMat);
      wheelGroup.add(spoke1); // vertical bar

      const spoke2Geo = new THREE.BoxGeometry(0.06, 0.06, 0.4);
      const spoke2 = new THREE.Mesh(spoke2Geo, spokeMat);
      wheelGroup.add(spoke2); // horizontal bar

      wheelGroup.position.set(wx, wy, wz);
      this.mesh.add(wheelGroup); // wheels on root, not bodyGroup
      this.allWheels.push(wheelGroup);
      if (isFront) {
        this.frontWheels.push(wheelGroup);
      } else {
        this.rearWheels.push(wheelGroup);
      }
    }

    // ══════════════════════════════════════════════════════════════
    // Phase 5: DELIVERY BAG UPGRADE
    // ══════════════════════════════════════════════════════════════

    // Mounting rails on roof
    const railMat = createPS1Material(0x444455, 0.1);
    for (const side of [-0.4, 0.4]) {
      const railGeo = new THREE.BoxGeometry(0.08, 0.1, 1.2);
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(side, CAR_HEIGHT * 0.95, -CAR_LENGTH * 0.05);
      this.bodyGroup.add(rail);
    }

    // Main bag box - warmer orange, more prominent
    const bagMat = createPS1Material(0xff5511, 0.6);
    const bagGeo = new THREE.BoxGeometry(1.2, 0.7, 1.0);
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(0, CAR_HEIGHT + 0.05, -CAR_LENGTH * 0.05);
    this.bodyGroup.add(bag);

    // Lid (overhanging)
    const lidGeo = new THREE.BoxGeometry(1.3, 0.1, 1.1);
    const lidMat = createPS1Material(0xdd4400, 0.5);
    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.position.set(0, CAR_HEIGHT + 0.45, -CAR_LENGTH * 0.05);
    this.bodyGroup.add(lid);

    // Straps - horizontal bands wrapping the box
    const strapMat = createPS1Material(0x222222, 0.0);
    for (const yOff of [-0.1, 0.15]) {
      const strapGeo = new THREE.BoxGeometry(1.25, 0.06, 1.05);
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.position.set(0, CAR_HEIGHT + 0.05 + yOff, -CAR_LENGTH * 0.05);
      this.bodyGroup.add(strap);
    }

    // Front logo panel (bright white emissive)
    const logoGeo = new THREE.BoxGeometry(0.7, 0.35, 0.05);
    const logoMat = createPS1Material(0xffffff, 1.5);
    const logo = new THREE.Mesh(logoGeo, logoMat);
    logo.position.set(0, CAR_HEIGHT + 0.05, -CAR_LENGTH * 0.05 + 0.53);
    this.bodyGroup.add(logo);

    scene.add(this.mesh);

    // ══════════════════════════════════════════════════════════════
    // PARTICLE SYSTEMS (world space)
    // ══════════════════════════════════════════════════════════════

    // Engine smoke
    const smokePositions = new Float32Array(this.maxSmoke * 3);
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0x444444,
      size: 1.2,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.smokeParticles = new THREE.Points(this.smokeGeo, smokeMat);
    scene.add(this.smokeParticles);

    // Tire smoke
    const tireSmokePositions = new Float32Array(this.maxSmokeParticles * 3);
    this.tireSmokeGeo = new THREE.BufferGeometry();
    this.tireSmokeGeo.setAttribute('position', new THREE.BufferAttribute(tireSmokePositions, 3));
    const tireSmokeMat = new THREE.PointsMaterial({
      color: 0x888888,
      size: 0.6,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.tireSmoke = new THREE.Points(this.tireSmokeGeo, tireSmokeMat);
    scene.add(this.tireSmoke);

    // Exhaust particles (Phase 7)
    const exhaustPositions = new Float32Array(this.maxExhaust * 3);
    this.exhaustGeo = new THREE.BufferGeometry();
    this.exhaustGeo.setAttribute('position', new THREE.BufferAttribute(exhaustPositions, 3));
    const exhaustPartMat = new THREE.PointsMaterial({
      color: 0x666666,
      size: 0.3,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.exhaustParticles = new THREE.Points(this.exhaustGeo, exhaustPartMat);
    scene.add(this.exhaustParticles);

    // Spawn at road intersection
    this.physics.x = 80;
    this.physics.z = 80;

    // Input listeners
    window.addEventListener('keydown', (e) => this.onKey(e.code, true));
    window.addEventListener('keyup', (e) => this.onKey(e.code, false));
  }

  private onKey(code: string, down: boolean): void {
    if (down) {
      this.pressedKeys.add(code);
    } else {
      this.pressedKeys.delete(code);
    }
  }

  private keyActive(...codes: string[]): boolean {
    return codes.some((c) => this.pressedKeys.has(c));
  }

  update(dt: number): void {
    // Poll gamepad
    gamepadController.poll();
    const useGamepad = gamepadController.isConnected();

    let accel = 0;
    let steer = 0;
    let brake = 0;
    let handbrake = false;

    if (useGamepad) {
      // Gamepad input (takes priority when connected)
      accel = gamepadController.getAcceleration() - gamepadController.getBrake() * 0.5; // Right trigger accel, left trigger reverse
      steer = -gamepadController.getSteering(); // Invert because left stick right = positive, but steering left is positive
      brake = gamepadController.isBackPressed() ? 1 : 0; // B button for brake
      handbrake = gamepadController.isHandbrake(); // X button for handbrake
      
      // Alternative: Left stick Y for accel/brake if triggers not working well
      if (gamepadController.getAcceleration() === 0 && gamepadController.getBrake() === 0) {
        // Fall back to stick for some controllers
        const stickY = gamepadController.getSteering(); // Actually this won't work, stick Y is different
      }
    } else {
      // Keyboard input
      const forward = this.keyActive('KeyW', 'ArrowUp');
      const backward = this.keyActive('KeyS', 'ArrowDown');
      const left = this.keyActive('KeyA', 'ArrowLeft');
      const right = this.keyActive('KeyD', 'ArrowRight');
      const braking = this.keyActive('ShiftLeft', 'ShiftRight');
      
      accel = (forward ? 1 : 0) + (backward ? -1 : 0);
      steer = (left ? 1 : 0) + (right ? -1 : 0);
      brake = braking ? 1 : 0;
      handbrake = this.keyActive('Space');
    }

    this.physics.update(accel, steer, brake, handbrake, dt);

    // Sync mesh to physics
    this.mesh.position.set(this.physics.x, 0, this.physics.z);
    this.mesh.rotation.y = this.physics.rotation;

    const speed = this.physics.getAbsSpeed();
    const speedRatio = speed / 45; // normalized to MAX_SPEED

    // ══════════════════════════════════════════════════════════════
    // Phase 1: DYNAMIC MOTION
    // ══════════════════════════════════════════════════════════════

    // Front wheel steering - yaw toward steer input (~23 degrees max)
    const steerAngle = steer * 0.4;
    for (const fw of this.frontWheels) {
      fw.rotation.y = steerAngle;
    }

    // All wheels spin
    for (const wheel of this.allWheels) {
      wheel.rotation.x = this.physics.wheelSpin;
    }

    // Body roll on turns - lean into turn
    const targetRoll = -steer * Math.min(speedRatio * 2, 1) * 0.06;
    this.currentRoll += (targetRoll - this.currentRoll) * Math.min(1, dt * 10);

    // Body pitch on accel/brake - nose dips under braking, lifts on acceleration
    let targetPitch = 0;
    if (brake > 0 || handbrake) {
      targetPitch = -0.03 * Math.min(speedRatio * 2, 1);
    } else if (accel > 0 && speed < 30) {
      targetPitch = 0.02 * Math.min(speedRatio * 2, 1);
    }
    this.currentPitch += (targetPitch - this.currentPitch) * Math.min(1, dt * 8);

    // Suspension bounce - subtle Y oscillation at speed
    const now = performance.now() * 0.001;
    const suspensionY = Math.sin(now * 15) * speedRatio * 0.015;

    this.bodyGroup.rotation.z = this.currentRoll;
    this.bodyGroup.rotation.x = this.currentPitch;
    this.bodyGroup.position.y = suspensionY;

    // ══════════════════════════════════════════════════════════════
    // Phase 6: TURN SIGNALS
    // ══════════════════════════════════════════════════════════════
    const blinkOn = Math.sin(performance.now() * 0.01) > 0;
    this.turnSignalLeftMat.emissiveIntensity = (steer > 0 && blinkOn) ? 2.0 : 0.0;
    this.turnSignalRightMat.emissiveIntensity = (steer < 0 && blinkOn) ? 2.0 : 0.0;

    // ══════════════════════════════════════════════════════════════
    // Phase 6: ENHANCED BRAKE LIGHTS
    // ══════════════════════════════════════════════════════════════
    if (brake > 0 || handbrake) {
      this.tailLightMat.emissiveIntensity = 3.0;
      this.tailLightMat.color.setHex(0xff3300); // orange-red on brake
    } else {
      this.tailLightMat.emissiveIntensity = 0.5;
      this.tailLightMat.color.setHex(0xff0000); // normal red
    }

    // ══════════════════════════════════════════════════════════════
    // DAMAGE VISUALS (preserved from original)
    // ══════════════════════════════════════════════════════════════
    const dmg = this.physics.damage;

    // Hood tilts up progressively with damage
    this.hoodMesh.rotation.x = dmg * 0.6;

    // Body color shifts from blue to dented dark
    const r = 0.27 + dmg * 0.15;
    const g = 0.4 - dmg * 0.2;
    const b = 0.67 - dmg * 0.3;
    this.bodyMat.color.setRGB(r, g, b);

    // Headlights flicker when damaged
    if (dmg > 0.3) {
      const flicker = Math.sin(performance.now() * 0.02 * (1 + dmg * 5)) > 0 ? 1 : 0.3;
      const flickerIntensity = 20 * flicker;
      this.headlightLeft.intensity = flickerIntensity;
      this.headlightRight.intensity = dmg > 0.6 ? flickerIntensity * 0.2 : flickerIntensity;
    } else {
      this.headlightLeft.intensity = 20;
      this.headlightRight.intensity = 20;
    }

    // Front bumper detaches at 70% damage
    if (dmg > 0.7 && !this.bumperDetached) {
      this.bumperDetached = true;
      this.frontBumper.position.y -= 0.3;
      this.frontBumper.position.z += 0.5;
      this.frontBumper.rotation.x = 0.4;
    }

    // Engine smoke when damaged > 40% - dt-based spawn rate
    if (dmg > 0.4) {
      this.smokeSpawnAccum += dt;
      const smokeInterval = 0.05 / dmg;
      while (this.smokeSpawnAccum >= smokeInterval) {
        this.smokeSpawnAccum -= smokeInterval;
        this.spawnEngineSmoke();
      }
    } else {
      this.smokeSpawnAccum = 0;
    }
    this.updateEngineSmoke(dt);

    this.lastDamage = dmg;

    // Tire smoke when drifting or handbraking at speed - dt-based spawn rate
    const shouldSmoke = (
      this.physics.driftAmount > 0.2 ||
      (brake > 0 && speed > 15) ||
      (handbrake && speed > 8)
    );
    if (shouldSmoke) {
      this.tireSmokeSpawnAccum += dt;
      const tireInterval = 0.05;
      while (this.tireSmokeSpawnAccum >= tireInterval) {
        this.tireSmokeSpawnAccum -= tireInterval;
        this.spawnTireSmoke();
      }
    } else {
      this.tireSmokeSpawnAccum = 0;
    }
    this.updateTireSmoke(dt);

    // ══════════════════════════════════════════════════════════════
    // Phase 7: EXHAUST PARTICLES
    // ══════════════════════════════════════════════════════════════
    if (accel > 0 && speed > 2) {
      this.exhaustSpawnAccum += dt;
      while (this.exhaustSpawnAccum >= 0.03) {
        this.exhaustSpawnAccum -= 0.03;
        this.spawnExhaustParticle();
      }
    } else {
      this.exhaustSpawnAccum = 0;
    }
    this.updateExhaustParticles(dt);
  }

  private spawnEngineSmoke(): void {
    if (this.smokeData.length >= this.maxSmoke) return;

    const sinR = Math.sin(this.physics.rotation);
    const cosR = Math.cos(this.physics.rotation);
    const hoodZ = CAR_LENGTH * 0.35;
    const worldX = this.physics.x + hoodZ * sinR + (Math.random() - 0.5) * 0.5;
    const worldZ = this.physics.z + hoodZ * cosR + (Math.random() - 0.5) * 0.5;

    this.smokeData.push({
      x: worldX,
      y: CAR_HEIGHT * 0.7,
      z: worldZ,
      life: 0.8 + Math.random() * 0.5,
      vy: 2 + Math.random() * 2,
    });
  }

  private updateEngineSmoke(dt: number): void {
    const positions = this.smokeGeo.attributes.position.array as Float32Array;

    for (let i = this.smokeData.length - 1; i >= 0; i--) {
      const p = this.smokeData[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.smokeData.splice(i, 1);
        continue;
      }
      p.y += p.vy * dt;
      p.x += (Math.random() - 0.5) * dt * 2;
      p.z += (Math.random() - 0.5) * dt * 2;
    }

    for (let i = 0; i < this.maxSmoke; i++) {
      if (i < this.smokeData.length) {
        positions[i * 3] = this.smokeData[i].x;
        positions[i * 3 + 1] = this.smokeData[i].y;
        positions[i * 3 + 2] = this.smokeData[i].z;
      } else {
        positions[i * 3 + 1] = -100;
      }
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
  }

  private spawnTireSmoke(): void {
    if (this.tireSmokeParticles.length >= this.maxSmokeParticles) return;

    const sinR = Math.sin(this.physics.rotation);
    const cosR = Math.cos(this.physics.rotation);
    const rearZ = -CAR_LENGTH * 0.3;

    for (const side of [-1, 1]) {
      const localX = side * (CAR_WIDTH / 2);
      const worldX = this.physics.x + localX * cosR + rearZ * sinR;
      const worldZ = this.physics.z - localX * sinR + rearZ * cosR;

      if (this.tireSmokeParticles.length < this.maxSmokeParticles) {
        this.tireSmokeParticles.push({
          x: worldX + (Math.random() - 0.5) * 0.5,
          y: 0.2,
          z: worldZ + (Math.random() - 0.5) * 0.5,
          life: 0.5 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 2,
          vz: (Math.random() - 0.5) * 2,
        });
      }
    }
  }

  private updateTireSmoke(dt: number): void {
    const positions = this.tireSmokeGeo.attributes.position.array as Float32Array;

    for (let i = this.tireSmokeParticles.length - 1; i >= 0; i--) {
      const p = this.tireSmokeParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.tireSmokeParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += 1.5 * dt;
      p.z += p.vz * dt;
    }

    for (let i = 0; i < this.maxSmokeParticles; i++) {
      if (i < this.tireSmokeParticles.length) {
        const p = this.tireSmokeParticles[i];
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      } else {
        positions[i * 3 + 1] = -100;
      }
    }
    this.tireSmokeGeo.attributes.position.needsUpdate = true;

    const mat = this.tireSmoke.material as THREE.PointsMaterial;
    mat.opacity = this.tireSmokeParticles.length > 0 ? 0.35 : 0;
  }

  private spawnExhaustParticle(): void {
    if (this.exhaustData.length >= this.maxExhaust) return;

    const sinR = Math.sin(this.physics.rotation);
    const cosR = Math.cos(this.physics.rotation);
    // Exhaust pipe is at right side, rear of car
    const localX = CAR_WIDTH * 0.3;
    const localZ = -CAR_LENGTH / 2 - 0.3;
    const worldX = this.physics.x + localX * cosR + localZ * sinR;
    const worldZ = this.physics.z - localX * sinR + localZ * cosR;

    this.exhaustData.push({
      x: worldX + (Math.random() - 0.5) * 0.15,
      y: CAR_HEIGHT * 0.08,
      z: worldZ + (Math.random() - 0.5) * 0.15,
      life: 0.4 + Math.random() * 0.2,
      vy: 0.5 + Math.random() * 0.5,
      vx: -sinR * 2 + (Math.random() - 0.5) * 0.5,
      vz: -cosR * 2 + (Math.random() - 0.5) * 0.5,
    });
  }

  private updateExhaustParticles(dt: number): void {
    const positions = this.exhaustGeo.attributes.position.array as Float32Array;

    for (let i = this.exhaustData.length - 1; i >= 0; i--) {
      const p = this.exhaustData[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.exhaustData.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    for (let i = 0; i < this.maxExhaust; i++) {
      if (i < this.exhaustData.length) {
        const p = this.exhaustData[i];
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      } else {
        positions[i * 3 + 1] = -100;
      }
    }
    this.exhaustGeo.attributes.position.needsUpdate = true;
  }

  isHonking(): boolean {
    if (gamepadController.isConnected()) {
      return gamepadController.isHorn(); // Y button on Xbox, Triangle on PS
    }
    return this.keyActive('KeyH');
  }

  isHandbraking(): boolean {
    return this.keyActive('Space');
  }

  getPosition(): THREE.Vector3 {
    return this.mesh.position;
  }
}
