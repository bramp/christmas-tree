import * as THREE from 'three';
import { createSeededRandom } from './christmasTree.js';

export interface OrnamentsOptions {
  /** Height of the foliage cone in meters (default: 2.0) */
  coneHeight?: number;
  /** Base radius of the foliage cone in meters (default: 0.7) */
  coneRadius?: number;
  /** Height of the exposed trunk below the foliage in meters (default: 0.35) */
  trunkHeight?: number;
  /** Number of baubles placed around the tree (default: 18) */
  count?: number;
  /** Deterministic PRNG seed (default: 2026) */
  seed?: number;
}

const BAUBLE_COLORS = [
  0xff1744, // Brilliant ruby red
  0xffd700, // Bright metallic gold
  0x00b0ff, // Electric sapphire blue
  0xffffff, // Mirror chrome silver
  0xe040fb, // Vibrant amethyst
  0x00e676, // Festive emerald
];

export class TreeOrnaments {
  public readonly group: THREE.Group;
  public readonly baubleMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>[];
  public readonly cubeCameras: THREE.CubeCamera[];

  private readonly coneHeight: number;
  private readonly coneRadius: number;
  private readonly trunkHeight: number;
  private readonly count: number;
  private readonly reflectionStudioGroup: THREE.Group;
  private nextRefreshIndex = 0;

  public constructor(options: OrnamentsOptions = {}) {
    this.coneHeight = options.coneHeight ?? 2.0;
    this.coneRadius = options.coneRadius ?? 0.7;
    this.trunkHeight = options.trunkHeight ?? 0.35;
    this.count = options.count ?? 18;
    const rng = createSeededRandom(options.seed ?? 2026);

    this.group = new THREE.Group();
    this.group.name = 'Ornaments';
    this.baubleMeshes = [];
    this.cubeCameras = [];
    this.reflectionStudioGroup = this.buildReflectionStudio();
    this.group.add(this.reflectionStudioGroup);

    this.buildBaubles(rng);
  }

  /**
   * Builds a hidden studio environment (warm room dome + bright softbox panels)
   * that is made visible only while CubeCameras capture reflections, so baubles
   * reflect both the real 3D tree/LEDs and bright studio highlights without
   * cluttering the main camera background.
   */
  private buildReflectionStudio(): THREE.Group {
    const studio = new THREE.Group();
    studio.name = 'OrnamentReflectionStudio';
    studio.visible = false;

    // Warm ambient room shell
    const domeGeo = new THREE.SphereGeometry(7.0, 24, 16);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x24344d,
      side: THREE.BackSide,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 1.2;
    studio.add(dome);

    // Bright overhead & side softbox panels for crisp specular reflections on baubles
    const panels: Array<{ pos: [number, number, number]; scale: [number, number]; color: number }> =
      [
        { pos: [2.6, 3.4, 2.8], scale: [2.8, 2.2], color: 0xffffff },
        { pos: [-3.0, 2.6, 2.2], scale: [2.4, 2.0], color: 0xffe4b5 },
        { pos: [0.0, 4.5, -2.5], scale: [3.5, 2.0], color: 0xdbeafe },
        { pos: [3.2, 1.5, -2.2], scale: [2.2, 1.8], color: 0xfff3cd },
      ];

    const lookTarget = new THREE.Vector3(0, 1.2, 0);
    for (const p of panels) {
      const planeGeo = new THREE.PlaneGeometry(p.scale[0], p.scale[1]);
      const planeMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(p.color).multiplyScalar(2.4),
        side: THREE.DoubleSide,
      });
      const panel = new THREE.Mesh(planeGeo, planeMat);
      panel.position.set(p.pos[0], p.pos[1], p.pos[2]);
      panel.lookAt(lookTarget);
      studio.add(panel);
    }

    return studio;
  }

  private buildBaubles(rng: () => number): void {
    const capGeometry = new THREE.CylinderGeometry(0.012, 0.014, 0.016, 10);
    const capMaterial = new THREE.MeshStandardMaterial({
      color: 0xffdf6b,
      metalness: 0.95,
      roughness: 0.18,
    });

    for (let i = 0; i < this.count; i++) {
      // Distribute from lower-middle to upper-middle of the cone
      const t = (i + 0.5) / Math.max(1, this.count);
      const hNorm = 0.08 + 0.76 * t + (rng() - 0.5) * 0.04;
      const clampedH = Math.min(0.88, Math.max(0.06, hNorm));

      const y = this.trunkHeight + clampedH * this.coneHeight;
      const coneSurfaceRadius = this.coneRadius * (1 - clampedH);

      // Golden angle spiral offset from branches
      const theta = i * 2.399963229728653 + 1.1 + (rng() - 0.5) * 0.3;
      const baubleRadius = 0.048 + 0.022 * rng() * (1 - 0.35 * clampedH);
      // Place slightly further out so baubles sit proudly on the branch tips
      const radialDist = Math.max(0.06, coneSurfaceRadius * (0.95 + 0.12 * rng()));

      const x = radialDist * Math.cos(theta);
      const z = radialDist * Math.sin(theta);

      const geometry = new THREE.SphereGeometry(baubleRadius, 24, 24);
      const colorHex = BAUBLE_COLORS[i % BAUBLE_COLORS.length] ?? 0xff1744;

      const renderTarget = new THREE.WebGLCubeRenderTarget(64, {
        format: THREE.RGBAFormat,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      const cubeCamera = new THREE.CubeCamera(0.04, 10.0, renderTarget);

      const material = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.22,
        metalness: 0.78,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
        envMap: renderTarget.texture,
        envMapIntensity: 2.5,
      });

      const bauble = new THREE.Mesh(geometry, material);
      bauble.position.set(x, y - baubleRadius * 0.25, z);
      bauble.castShadow = true;
      bauble.receiveShadow = true;

      cubeCamera.position.copy(bauble.position);
      this.cubeCameras.push(cubeCamera);
      this.group.add(cubeCamera);

      // Gold hanger cap on top of each bauble
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.y = baubleRadius;
      bauble.add(cap);

      this.baubleMeshes.push(bauble);
      this.group.add(bauble);
    }
  }

  /**
   * Updates the CubeCamera environment maps for baubles so they reflect
   * both the studio softboxes and nearby glowing LEDs.
   *
   * @param batchSize Number of baubles to update in this call (defaults to all).
   */
  public updateReflections(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    batchSize = this.baubleMeshes.length,
  ): void {
    if (!this.group.visible || this.baubleMeshes.length === 0) return;

    this.reflectionStudioGroup.visible = true;
    const total = this.baubleMeshes.length;
    const count = Math.min(total, Math.max(1, batchSize));

    for (let k = 0; k < count; k++) {
      const idx = (this.nextRefreshIndex + k) % total;
      const bauble = this.baubleMeshes[idx];
      const cubeCamera = this.cubeCameras[idx];
      if (!bauble || !cubeCamera) continue;
      bauble.visible = false;
      cubeCamera.update(renderer, scene);
      bauble.visible = true;
    }

    this.nextRefreshIndex = (this.nextRefreshIndex + count) % total;
    this.reflectionStudioGroup.visible = false;
  }
}
