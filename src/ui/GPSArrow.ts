import * as THREE from 'three';

/**
 * Crazy Taxi-style floating GPS arrow that rotates to point toward the current destination.
 * Proper arrow shape (shaft + arrowhead) so direction is unmistakable.
 */
export class GPSArrow {
  private group: THREE.Group;
  private material: THREE.MeshBasicMaterial;
  private ringMaterial: THREE.MeshBasicMaterial;
  private targetX = 0;
  private targetZ = 0;
  private hasTarget = false;
  private time = 0;

  constructor(private scene: THREE.Scene) {
    this.group = new THREE.Group();

    this.material = new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      transparent: true,
      opacity: 0.95,
      fog: false,
    });

    // Arrowhead (cone) - points along +Z
    const headGeo = new THREE.ConeGeometry(1.8, 3.5, 4);
    headGeo.rotateX(Math.PI / 2); // tip faces +Z
    const head = new THREE.Mesh(headGeo, this.material);
    head.position.z = 2.5; // tip at z=4.25
    this.group.add(head);

    // Shaft (box) - behind the arrowhead
    const shaftGeo = new THREE.BoxGeometry(0.8, 0.8, 4);
    const shaft = new THREE.Mesh(shaftGeo, this.material);
    shaft.position.z = -1.2; // extends behind the head
    this.group.add(shaft);

    // Tail fins (two small triangles angled outward)
    const finGeo = new THREE.ConeGeometry(0.6, 1.5, 3);
    finGeo.rotateX(-Math.PI / 2); // point backward (-Z)
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, this.material);
      fin.position.set(side * 0.9, 0, -3.0);
      fin.rotation.z = side * 0.3;
      this.group.add(fin);
    }

    // Outline/glow - slightly larger dark version behind for contrast
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x003311,
      transparent: true,
      opacity: 0.5,
      fog: false,
    });
    const outlineHead = new THREE.ConeGeometry(2.2, 4.0, 4);
    outlineHead.rotateX(Math.PI / 2);
    const outline = new THREE.Mesh(outlineHead, outlineMat);
    outline.position.z = 2.5;
    outline.position.y = -0.1;
    this.group.add(outline);

    // Pulsing ring
    const ringGeo = new THREE.RingGeometry(3.0, 3.5, 16);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      fog: false,
    });
    const ring = new THREE.Mesh(ringGeo, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    this.group.add(ring);

    // Distance text would go here in a full implementation

    this.group.visible = false;
    this.scene.add(this.group);
  }

  setTarget(x: number, z: number, phase: 'PICKING_UP' | 'DELIVERING'): void {
    this.targetX = x;
    this.targetZ = z;
    this.hasTarget = true;

    // Green for pickup, orange for delivery
    const color = phase === 'PICKING_UP' ? 0x00ff66 : 0xff8800;
    this.material.color.setHex(color);
    this.ringMaterial.color.setHex(color);
  }

  clearTarget(): void {
    this.hasTarget = false;
    this.group.visible = false;
  }

  update(playerX: number, playerZ: number, dt: number): void {
    this.time += dt;

    if (!this.hasTarget) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;

    // Position above player
    const bobY = Math.sin(this.time * 3) * 0.4;
    this.group.position.set(playerX, 12 + bobY, playerZ);

    // Rotate entire group to point toward target
    const dx = this.targetX - playerX;
    const dz = this.targetZ - playerZ;
    const angle = Math.atan2(dx, dz);
    this.group.rotation.y = angle;

    // Slight tilt toward target (lean forward)
    const dist = Math.sqrt(dx * dx + dz * dz);
    this.group.rotation.x = Math.min(0.2, dist / 500);

    // Pulse ring
    const pulse = Math.sin(this.time * 4) * 0.15 + 1.0;
    this.ringMaterial.opacity = 0.15 + Math.sin(this.time * 3) * 0.1;

    // Scale based on distance
    const scale = Math.min(1.8, 0.9 + dist / 150);
    this.group.scale.set(scale, scale, scale);
  }

  dispose(): void {
    this.scene.remove(this.group);
  }
}
