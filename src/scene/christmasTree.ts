import * as THREE from 'three';
import type { Vec3 } from '../types/core.js';

export interface ChristmasTreeOptions {
  /** Height of the foliage cone in meters (default: 2.0) */
  coneHeight?: number;
  /** Base radius of the foliage cone in meters (default: 0.7) */
  coneRadius?: number;
  /** Height of the exposed trunk below the foliage in meters (default: 0.35) */
  trunkHeight?: number;
  /** Number of protruding branch cones for depth and occlusion (default: 40) */
  branchCount?: number;
  /** Number of addressable LEDs along the strand (default: 128) */
  ledCount?: number;
  /** Number of helical turns the LED strand makes around the tree (default: 6.5) */
  helixTurns?: number;
  /** Deterministic PRNG seed (default: 1337) */
  seed?: number;
}

/**
 * Simple deterministic Mulberry32 PRNG returning values in [0, 1).
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ChristmasTree {
  public readonly group: THREE.Group;
  public readonly ledPositions: Map<number, Vec3>;
  public readonly ledMeshes: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[];
  public readonly branchGroup: THREE.Group;

  private readonly coneHeight: number;
  private readonly coneRadius: number;
  private readonly trunkHeight: number;
  private readonly branchCount: number;
  private readonly ledCount: number;
  private readonly helixTurns: number;

  public constructor(options: ChristmasTreeOptions = {}) {
    this.coneHeight = options.coneHeight ?? 2.0;
    this.coneRadius = options.coneRadius ?? 0.7;
    this.trunkHeight = options.trunkHeight ?? 0.35;
    this.branchCount = options.branchCount ?? 40;
    this.ledCount = options.ledCount ?? 128;
    this.helixTurns = options.helixTurns ?? 6.5;
    const rng = createSeededRandom(options.seed ?? 1337);

    this.group = new THREE.Group();
    this.group.name = 'ChristmasTree';
    this.branchGroup = new THREE.Group();
    this.branchGroup.name = 'Branches';
    this.ledPositions = new Map<number, Vec3>();
    this.ledMeshes = [];

    this.buildTrunk();
    this.buildFoliageCone();
    this.buildBranches(rng);
    this.buildStarTopper();
    this.buildLedStrand(rng);
  }

  private buildTrunk(): void {
    const geometry = new THREE.CylinderGeometry(0.11, 0.15, this.trunkHeight + 0.2, 16);
    const material = new THREE.MeshStandardMaterial({
      color: 0x4a2f1b,
      roughness: 0.9,
      metalness: 0.05,
    });
    const trunk = new THREE.Mesh(geometry, material);
    trunk.name = 'Trunk';
    trunk.position.y = (this.trunkHeight + 0.2) / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.group.add(trunk);
  }

  private buildFoliageCone(): void {
    const geometry = new THREE.ConeGeometry(this.coneRadius, this.coneHeight, 32, 8);
    const material = new THREE.MeshStandardMaterial({
      color: 0x164a28,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    });
    const cone = new THREE.Mesh(geometry, material);
    cone.name = 'FoliageCone';
    cone.position.y = this.trunkHeight + this.coneHeight / 2;
    cone.castShadow = true;
    cone.receiveShadow = true;
    this.group.add(cone);
  }

  private buildBranches(rng: () => number): void {
    const branchMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d5c32,
      roughness: 0.85,
      metalness: 0.05,
      flatShading: true,
    });

    for (let i = 0; i < this.branchCount; i++) {
      // Normalized height along the cone (avoid very tip)
      const hNorm = 0.06 + 0.82 * Math.pow(rng(), 0.85);
      const y = this.trunkHeight + hNorm * this.coneHeight;
      const radiusAtY = this.coneRadius * (1 - hNorm);

      // Golden-angle spiral + jitter for balanced distribution
      const theta = i * 2.399963229728653 + (rng() - 0.5) * 0.35;
      const branchLength = (0.18 + 0.14 * rng()) * (1 - 0.45 * hNorm);
      const branchRadius = branchLength * (0.38 + 0.12 * rng());

      const geometry = new THREE.ConeGeometry(branchRadius, branchLength, 8);
      const branch = new THREE.Mesh(geometry, branchMaterial);

      // Position near the cone surface protruding outward and slightly upward
      const radialDist = Math.max(0.05, radiusAtY - branchLength * 0.2);
      branch.position.set(radialDist * Math.cos(theta), y, radialDist * Math.sin(theta));

      // Tilt branch outward from the trunk
      const outwardDir = new THREE.Vector3(
        Math.cos(theta),
        0.35 + 0.15 * rng(),
        Math.sin(theta),
      ).normalize();
      branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outwardDir);

      branch.castShadow = true;
      branch.receiveShadow = true;
      this.branchGroup.add(branch);
    }

    this.group.add(this.branchGroup);
  }

  private buildStarTopper(): void {
    const geometry = new THREE.OctahedronGeometry(0.11, 0);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xffab00,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.8,
    });
    const star = new THREE.Mesh(geometry, material);
    star.name = 'StarTopper';
    star.position.y = this.trunkHeight + this.coneHeight + 0.07;
    star.rotation.y = Math.PI / 4;
    this.group.add(star);
  }

  private buildLedStrand(rng: () => number): void {
    const ledGeometry = new THREE.SphereGeometry(0.018, 12, 12);
    const ledGroup = new THREE.Group();
    ledGroup.name = 'LedStrand';

    const wirePoints: THREE.Vector3[] = [];

    for (let id = 0; id < this.ledCount; id++) {
      // Progress from bottom (0.04) to near top (0.94) of the cone
      const t = id / Math.max(1, this.ledCount - 1);
      const hNorm = 0.04 + 0.9 * t + (rng() - 0.5) * 0.012;
      const clampedH = Math.min(0.96, Math.max(0.02, hNorm));

      const y = this.trunkHeight + clampedH * this.coneHeight;
      const surfaceRadius = this.coneRadius * (1 - clampedH);

      const angle = t * this.helixTurns * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const radialOffset = 0.015 + (rng() - 0.5) * 0.025;
      const r = Math.max(0.03, surfaceRadius + radialOffset);

      const x = r * Math.cos(angle);
      const z = r * Math.sin(angle);

      const pos: Vec3 = [x, y, z];
      this.ledPositions.set(id, pos);
      wirePoints.push(new THREE.Vector3(x, y, z));

      const material = new THREE.MeshBasicMaterial({
        color: this.getDecorativeColor(id, 0),
      });
      const mesh = new THREE.Mesh(ledGeometry, material);
      mesh.position.set(x, y, z);
      mesh.userData = { ledId: id };

      this.ledMeshes.push(mesh);
      ledGroup.add(mesh);
    }

    // Subtle dark-green wire connecting consecutive LEDs
    if (wirePoints.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(wirePoints);
      const wireGeometry = new THREE.BufferGeometry().setFromPoints(
        curve.getPoints(this.ledCount * 3),
      );
      const wireMaterial = new THREE.LineBasicMaterial({
        color: 0x0d2b16,
        transparent: true,
        opacity: 0.65,
      });
      const wire = new THREE.Line(wireGeometry, wireMaterial);
      wire.name = 'StrandWire';
      ledGroup.add(wire);
    }

    this.group.add(ledGroup);
  }

  /**
   * Computes a warm festive color for LED `id` at elapsed time `timeSec`.
   */
  public getDecorativeColor(id: number, timeSec: number): THREE.Color {
    const palette = [
      0xff3b30, // Warm red
      0xffcc00, // Gold
      0x34c759, // Emerald green
      0x00b0ff, // Ice blue
      0xff9500, // Warm amber
      0xfff4d6, // Warm white
    ];
    const baseHex = palette[id % palette.length] ?? 0xfff4d6;
    const color = new THREE.Color(baseHex);

    // Gentle traveling wave + per-LED twinkle
    const wave = 0.72 + 0.28 * Math.sin(timeSec * 2.8 - id * 0.22);
    const twinkle = 0.85 + 0.15 * Math.cos(timeSec * 5.3 + id * 1.7);
    color.multiplyScalar(wave * twinkle);
    return color;
  }

  /**
   * Updates LED colors for the interactive decorative animation mode.
   */
  public updateDecorativeAnimation(timeSec: number): void {
    for (let id = 0; id < this.ledMeshes.length; id++) {
      const mesh = this.ledMeshes[id];
      if (!mesh) continue;
      mesh.visible = true;
      mesh.material.color.copy(this.getDecorativeColor(id, timeSec));
    }
  }
}
