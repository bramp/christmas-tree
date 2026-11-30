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
  0xd32f2f, // Crimson red
  0xffb300, // Metallic gold
  0x1976d2, // Royal blue
  0xe0e0e0, // Polished silver
  0x8e24aa, // Deep plum
  0x00897b, // Teal
];

export class TreeOrnaments {
  public readonly group: THREE.Group;
  public readonly baubleMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>[];

  private readonly coneHeight: number;
  private readonly coneRadius: number;
  private readonly trunkHeight: number;
  private readonly count: number;

  public constructor(options: OrnamentsOptions = {}) {
    this.coneHeight = options.coneHeight ?? 2.0;
    this.coneRadius = options.coneRadius ?? 0.7;
    this.trunkHeight = options.trunkHeight ?? 0.35;
    this.count = options.count ?? 18;
    const rng = createSeededRandom(options.seed ?? 2026);

    this.group = new THREE.Group();
    this.group.name = 'Ornaments';
    this.baubleMeshes = [];

    this.buildBaubles(rng);
  }

  private buildBaubles(rng: () => number): void {
    const capGeometry = new THREE.CylinderGeometry(0.012, 0.014, 0.016, 10);
    const capMaterial = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.9,
      roughness: 0.25,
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
      const baubleRadius = 0.042 + 0.022 * rng() * (1 - 0.35 * clampedH);
      const radialDist = Math.max(0.06, coneSurfaceRadius * (0.86 + 0.14 * rng()));

      const x = radialDist * Math.cos(theta);
      const z = radialDist * Math.sin(theta);

      const geometry = new THREE.SphereGeometry(baubleRadius, 20, 20);
      const colorHex = BAUBLE_COLORS[i % BAUBLE_COLORS.length] ?? 0xd32f2f;
      const material = new THREE.MeshStandardMaterial({
        color: colorHex,
        metalness: 0.92,
        roughness: 0.08,
      });

      const bauble = new THREE.Mesh(geometry, material);
      bauble.position.set(x, y - baubleRadius * 0.3, z);
      bauble.castShadow = true;
      bauble.receiveShadow = true;

      // Tiny gold hanger cap on top of each bauble
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.y = baubleRadius;
      bauble.add(cap);

      this.baubleMeshes.push(bauble);
      this.group.add(bauble);
    }
  }
}
