import * as THREE from 'three';
import { RENDER_WIDTH, RENDER_HEIGHT } from '../config.ts';

/** PS1-style post-processing: low-res render + color quantization + subtle grain.
 *  NO vignette, NO scanlines - those were making everything invisible. */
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
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec4 color = texture2D(u_texture, vUv);

    // PS1 color quantization - reduce to ~32 levels per channel (15-bit color)
    color.rgb = floor(color.rgb * 31.0 + 0.5) / 31.0;

    // Very subtle film grain (adds texture without darkening)
    float grain = hash(vUv * u_resolution + u_time * 100.0) * 0.03 - 0.015;
    color.rgb += grain;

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
