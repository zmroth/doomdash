import * as THREE from 'three';

/**
 * Crazy Taxi-style floating GPS arrow. Flat chevron design positioned ahead
 * of the car at a height the camera can actually see.
 */
export class GPSArrow {
  private group: THREE.Group;
  private mainMat: THREE.MeshBasicMaterial;
  private outlineMat: THREE.MeshBasicMaterial;
  private ringMaterial: THREE.MeshBasicMaterial;
  private targetX = 0;
  private targetZ = 0;
  private hasTarget = false;
  private time = 0;

  constructor(private scene: THREE.Scene) {
    this.group = new THREE.Group();

    // Bright arrow material - full opacity, no fog
    this.mainMat = new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      fog: false,
    });

    // Dark outline for contrast against any background
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x001108,
      fog: false,
    });

    // --- Flat chevron arrow shape ---
    // Built from two angled flat boxes forming a ">" pointing +Z

    const armLength = 3.0;
    const armWidth = 1.2;
    const armThick = 0.3;
    const chevronAngle = 0.45; // radians, how wide the V opens

    // Right arm of chevron
    const armGeo = new THREE.BoxGeometry(armWidth, armThick, armLength);
    const rightArm = new THREE.Mesh(armGeo, this.mainMat);
    rightArm.position.set(armWidth * 0.35, 0, 0);
    rightArm.rotation.y = -chevronAngle;
    this.group.add(rightArm);

    // Left arm of chevron
    const leftArm = new THREE.Mesh(armGeo, this.mainMat);
    leftArm.position.set(-armWidth * 0.35, 0, 0);
    leftArm.rotation.y = chevronAngle;
    this.group.add(leftArm);

    // Pointed tip cap at the front
    const tipGeo = new THREE.ConeGeometry(0.8, 1.5, 3);
    tipGeo.rotateX(Math.PI / 2);
    const tip = new THREE.Mesh(tipGeo, this.mainMat);
    tip.position.z = armLength * 0.75;
    this.group.add(tip);

    // --- Outline (slightly larger dark version behind each piece) ---
    const outArmGeo = new THREE.BoxGeometry(armWidth + 0.4, armThick + 0.3, armLength + 0.3);

    const outRight = new THREE.Mesh(outArmGeo, this.outlineMat);
    outRight.position.set(armWidth * 0.35, -0.1, 0);
    outRight.rotation.y = -chevronAngle;
    this.group.add(outRight);

    const outLeft = new THREE.Mesh(outArmGeo, this.outlineMat);
    outLeft.position.set(-armWidth * 0.35, -0.1, 0);
    outLeft.rotation.y = chevronAngle;
    this.group.add(outLeft);

    const outTipGeo = new THREE.ConeGeometry(1.1, 1.8, 3);
    outTipGeo.rotateX(Math.PI / 2);
    const outTip = new THREE.Mesh(outTipGeo, this.outlineMat);
    outTip.position.set(0, -0.1, armLength * 0.75);
    this.group.add(outTip);

    // --- Pulsing ring on the ground plane of the arrow ---
    const ringGeo = new THREE.RingGeometry(2.5, 3.0, 12);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      fog: false,
    });
    const ring = new THREE.Mesh(ringGeo, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    this.group.add(ring);

    this.group.visible = false;
    this.scene.add(this.group);
  }

  setTarget(x: number, z: number, phase: 'PICKING_UP' | 'DELIVERING'): void {
    this.targetX = x;
    this.targetZ = z;
    this.hasTarget = true;

    // Green for pickup, orange for delivery
    const color = phase === 'PICKING_UP' ? 0x00ff66 : 0xff8800;
    const outlineColor = phase === 'PICKING_UP' ? 0x001108 : 0x1a0800;
    this.mainMat.color.setHex(color);
    this.outlineMat.color.setHex(outlineColor);
    this.ringMaterial.color.setHex(color);
  }

  clearTarget(): void {
    this.hasTarget = false;
    this.group.visible = false;
  }

  update(playerX: number, playerZ: number, playerRotation: number, dt: number): void {
    this.time += dt;

    if (!this.hasTarget) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;

    // Position: 8 units ahead of car in driving direction, at y=5
    // This places the arrow in the upper-center of the viewport
    const aheadDist = 8;
    const arrowX = playerX + Math.sin(playerRotation) * aheadDist;
    const arrowZ = playerZ + Math.cos(playerRotation) * aheadDist;
    const bobY = Math.sin(this.time * 3) * 0.3;
    this.group.position.set(arrowX, 5 + bobY, arrowZ);

    // Rotate to point toward target (from arrow position, not player position)
    const dx = this.targetX - arrowX;
    const dz = this.targetZ - arrowZ;
    const angle = Math.atan2(dx, dz);
    this.group.rotation.y = angle;

    // Tilt flat toward camera (slight X rotation so it's face-on from behind)
    this.group.rotation.x = 0.35;

    // Pulse ring opacity
    this.ringMaterial.opacity = 0.15 + Math.sin(this.time * 4) * 0.1;

    // Scale based on distance to target
    const dist = Math.sqrt(dx * dx + dz * dz);
    const scale = Math.min(2.0, 1.2 + dist / 200);
    this.group.scale.set(scale, scale, scale);
  }

  dispose(): void {
    this.scene.remove(this.group);
  }
}
