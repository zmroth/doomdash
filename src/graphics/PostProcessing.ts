import * as THREE from 'three';
import { RENDER_WIDTH, RENDER_HEIGHT } from '../config.ts';

/** PS1-style post-processing: low-res render + color quantization + CRT effects.
 * Includes scanlines, subtle curvature, dithering, and film grain. */
const postVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const postFragmentShader = /* glsl */ `
  uniform sampler2D u_texture;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform float u_scanlineIntensity;
  uniform float u_curvature;
  uniform float u_vignette;
  uniform float u_ditherAmount;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  // 4x4 Bayer dither matrix
  float bayer(vec2 coord) {
    int x = int(mod(coord.x, 4.0));
    int y = int(mod(coord.y, 4.0));
    float m[16];
    m[0] = 0.0;  m[1] = 8.0;  m[2] = 2.0;  m[3] = 10.0;
    m[4] = 12.0; m[5] = 4.0;  m[6] = 14.0; m[7] = 6.0;
    m[8] = 3.0;  m[9] = 11.0; m[10] = 1.0; m[11] = 9.0;
    m[12] = 15.0; m[13] = 7.0; m[14] = 13.0; m[15] = 5.0;
    return m[y * 4 + x] / 16.0;
  }

  void main() {
    vec2 uv = vUv;
    
    // PS1-style mild curvature (barrel distortion)
    vec2 centered = uv - 0.5;
    float r2 = dot(centered, centered) * u_curvature;
    uv = uv + centered * r2 * 0.1;
    
    // Clamp to prevent sampling outside texture
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }
    
    vec4 color = texture2D(u_texture, uv);

    // PS1 color quantization - reduce to ~32 levels per channel (15-bit color)
    vec3 quantColor = floor(color.rgb * 31.0 + 0.5) / 31.0;
    
    // Crush blacks for darker, more contrasty look
    quantColor = pow(quantColor, vec3(1.2)); // Gamma curve to darken shadows
    quantColor = max(quantColor - 0.08, 0.0) / (1.0 - 0.08); // Lift blacks then normalize
    
    // Bayer dithering to smooth quantization bands
    float dither = bayer(uv * u_resolution) * u_ditherAmount - (u_ditherAmount * 0.5);
    color.rgb = quantColor + dither;

    // Subtle film grain (adds texture without darkening)
    float grain = hash(uv * u_resolution + u_time * 100.0) * 0.03 - 0.015;
    color.rgb += grain;

    // CRT scanlines - horizontal lines
    float scanline = sin(uv.y * u_resolution.y * 3.14159) * 0.5 + 0.5;
    scanline = pow(scanline, 0.5); // Soften
    float scanlineDarkening = 1.0 - (1.0 - scanline) * u_scanlineIntensity;
    color.rgb *= scanlineDarkening;

    // Very subtle vignette
    float vig = 1.0 - dot(centered, centered) * u_vignette;
    color.rgb *= vig;

    gl_FragColor = color;
  }
`;

export class PostProcessing {
  private renderTarget: THREE.WebGLRenderTarget;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private postMaterial: THREE.ShaderMaterial;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.renderTarget = new THREE.WebGLRenderTarget(RENDER_WIDTH, RENDER_HEIGHT, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
    });

    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene = new THREE.Scene();

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        u_texture: { value: this.renderTarget.texture },
        u_time: { value: 0 },
        u_resolution: { value: new THREE.Vector2(RENDER_WIDTH, RENDER_HEIGHT) },
        u_scanlineIntensity: { value: 0.15 },
        u_curvature: { value: 0.08 },
        u_vignette: { value: 0.3 },
        u_ditherAmount: { value: 0.02 },
      },
      vertexShader: postVertexShader,
      fragmentShader: postFragmentShader,
      depthTest: false,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.postMaterial
    );
    this.postScene.add(quad);
  }

  resize(width: number, height: number): void {
    const aspect = width / height;
    const newWidth = Math.floor(RENDER_HEIGHT * aspect);
    this.renderTarget.setSize(newWidth, RENDER_HEIGHT);
    this.postMaterial.uniforms.u_resolution.value.set(newWidth, RENDER_HEIGHT);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number): void {
    this.postMaterial.uniforms.u_time.value = time;

    // Render scene to low-res target (PS1 pixelation)
    this.renderer.setRenderTarget(this.renderTarget);
    this.renderer.render(scene, camera);

    // Render post-processed quad to screen (nearest-neighbor upscale)
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
