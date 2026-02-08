import * as THREE from 'three';

/**
 * Night sky dome with stars and a moon.
 * Uses a large inverted sphere with a gradient shader for the sky,
 * plus point sprites for stars and a simple moon disc.
 */
export function createSkyDome(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group();

  // Sky sphere - gradient from dark horizon to darker zenith
  const skyGeo = new THREE.SphereGeometry(400, 16, 12);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      topColor: { value: new THREE.Color(0x020215) },
      bottomColor: { value: new THREE.Color(0x0a0a2e) },
      horizonColor: { value: new THREE.Color(0x0f1035) },
      offset: { value: 10 },
      exponent: { value: 0.6 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 horizonColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + offset).y;
        // Blend: bottom -> horizon -> top
        if (h < 0.0) {
          gl_FragColor = vec4(bottomColor, 1.0);
        } else if (h < 0.3) {
          float t = h / 0.3;
          gl_FragColor = vec4(mix(horizonColor, topColor, pow(t, exponent)), 1.0);
        } else {
          gl_FragColor = vec4(topColor, 1.0);
        }
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  // Stars - scattered points on the upper hemisphere
  const starCount = 200;
  const starPositions = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.45; // upper hemisphere only
    const r = 380;

    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi); // Y is up
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    starSizes[i] = 1.5 + Math.random() * 2.5;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('size', new THREE.BufferAttribute(starSizes, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
    },
    vertexShader: `
      attribute float size;
      uniform float time;
      varying float vBrightness;
      void main() {
        vBrightness = 0.5 + 0.5 * sin(time * 0.5 + position.x * 0.1 + position.z * 0.1);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (300.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vBrightness;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float alpha = (1.0 - d * 2.0) * vBrightness;
        gl_FragColor = vec4(0.8, 0.85, 1.0, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // Moon - simple bright disc
  const moonGeo = new THREE.CircleGeometry(15, 16);
  const moonMat = new THREE.MeshBasicMaterial({
    color: 0xddddaa,
    transparent: true,
    opacity: 0.6,
    side: THREE.DoubleSide,
    fog: false,
  });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  moon.position.set(150, 300, -200);
  moon.lookAt(0, 0, 0);
  group.add(moon);

  // Moon glow
  const glowGeo = new THREE.CircleGeometry(30, 16);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x8888aa,
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    fog: false,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  glow.position.copy(moon.position);
  glow.lookAt(0, 0, 0);
  group.add(glow);

  scene.add(group);

  return group;
}

/** Update star twinkle. Call each frame with elapsed time. */
export function updateSkyDome(skyGroup: THREE.Group, time: number): void {
  // Find the stars Points object and update time uniform
  for (const child of skyGroup.children) {
    if (child instanceof THREE.Points) {
      const mat = child.material as THREE.ShaderMaterial;
      mat.uniforms.time.value = time;
      break;
    }
  }
}
