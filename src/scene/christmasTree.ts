import * as THREE from 'three';
import type { Vec3 } from '../types/core.js';
import { TreeOrnaments } from './ornaments.js';

export type TreeStyle = 'fractal' | 'cone';
export type LedMode = 'twinkle' | 'steady' | 'off';

const LED_PALETTE = [
  0xff2a1f, // Vibrant red
  0xffd000, // Bright gold
  0x1ee65a, // Emerald green
  0x00c8ff, // Ice blue
  0xff7b00, // Warm amber
  0xfff5d6, // Warm white
] as const;

const SPARKLE_WHITE = new THREE.Color(0xffffff);

export interface ChristmasTreeOptions {
  /** Height of the foliage cone in meters (default: 2.0) */
  coneHeight?: number;
  /** Base radius of the foliage cone in meters (default: 0.7) */
  coneRadius?: number;
  /** Height of the exposed trunk below the foliage in meters (default: 0.35) */
  trunkHeight?: number;
  /** Number of primary boughs for simple cone style (default: 40) */
  branchCount?: number;
  /** Number of addressable LEDs along the strand (default: 128) */
  ledCount?: number;
  /** Number of helical turns the LED strand makes around the tree (default: 6.5) */
  helixTurns?: number;
  /** Number of decorative ornaments (default: 18) */
  ornamentCount?: number;
  /** Initial tree geometry style (default: 'fractal') */
  style?: TreeStyle;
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
  public readonly fractalGroup: THREE.Group;
  public readonly coneGroup: THREE.Group;
  public readonly ledGroup: THREE.Group;
  public readonly starMesh: THREE.Mesh;
  public readonly ornaments: TreeOrnaments;
  public readonly strandWire: THREE.Line | null;

  private readonly coneHeight: number;
  private readonly coneRadius: number;
  private readonly trunkHeight: number;
  private readonly branchCount: number;
  private readonly ledCount: number;
  private readonly helixTurns: number;
  private currentStyle: TreeStyle;
  private currentLedMode: LedMode = 'twinkle';
  private ledStateDirty = true;

  public constructor(options: ChristmasTreeOptions = {}) {
    this.coneHeight = options.coneHeight ?? 2.0;
    this.coneRadius = options.coneRadius ?? 0.7;
    this.trunkHeight = options.trunkHeight ?? 0.35;
    this.branchCount = options.branchCount ?? 40;
    this.ledCount = options.ledCount ?? 128;
    this.helixTurns = options.helixTurns ?? 6.5;
    this.currentStyle = options.style ?? 'fractal';
    const seed = options.seed ?? 1337;
    const rng = createSeededRandom(seed);

    this.group = new THREE.Group();
    this.group.name = 'ChristmasTree';
    this.branchGroup = new THREE.Group();
    this.branchGroup.name = 'Branches';
    this.fractalGroup = new THREE.Group();
    this.fractalGroup.name = 'FractalFoliage';
    this.coneGroup = new THREE.Group();
    this.coneGroup.name = 'ConeFoliage';
    this.ledGroup = new THREE.Group();
    this.ledGroup.name = 'LedStrand';

    this.ledPositions = new Map<number, Vec3>();
    this.ledMeshes = [];

    this.buildTrunk();
    this.buildConeFoliage(createSeededRandom(seed + 1));
    this.buildFractalFoliage(createSeededRandom(seed + 2));
    this.starMesh = this.buildStarTopper();
    this.strandWire = this.buildLedStrand(rng);
    this.ornaments = new TreeOrnaments({
      coneHeight: this.coneHeight,
      coneRadius: this.coneRadius,
      trunkHeight: this.trunkHeight,
      count: options.ornamentCount ?? 18,
      ledPositions: this.ledPositions,
      seed: seed + 100,
    });
    this.group.add(this.ornaments.group);
    this.ornaments.syncLedColors(this.ledMeshes, false);

    this.setTreeStyle(this.currentStyle);
  }

  private buildTrunk(): void {
    // Full central trunk extending up to the top of the tree for fractal branches
    const totalHeight = this.trunkHeight + this.coneHeight * 0.92;
    const geometry = new THREE.CylinderGeometry(0.025, 0.14, totalHeight, 14);
    const material = new THREE.MeshStandardMaterial({
      color: 0x3b2414,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.2,
    });
    const trunk = new THREE.Mesh(geometry, material);
    trunk.name = 'Trunk';
    trunk.position.y = totalHeight / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.group.add(trunk);
  }

  private buildConeFoliage(rng: () => number): void {
    const geometry = new THREE.ConeGeometry(this.coneRadius, this.coneHeight, 32, 8);
    const material = new THREE.MeshStandardMaterial({
      color: 0x0d331a,
      roughness: 0.9,
      metalness: 0.04,
      envMapIntensity: 0.25,
      flatShading: true,
    });
    const cone = new THREE.Mesh(geometry, material);
    cone.name = 'FoliageCone';
    cone.position.y = this.trunkHeight + this.coneHeight / 2;
    cone.castShadow = true;
    cone.receiveShadow = true;
    this.coneGroup.add(cone);

    const branchMaterial = new THREE.MeshStandardMaterial({
      color: 0x124222,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.25,
      flatShading: true,
    });
    const unitBranchGeo = new THREE.ConeGeometry(1, 1, 8);

    for (let i = 0; i < this.branchCount; i++) {
      // Normalized height along the cone (avoid very tip)
      const hNorm = 0.06 + 0.82 * Math.pow(rng(), 0.85);
      const y = this.trunkHeight + hNorm * this.coneHeight;
      const radiusAtY = this.coneRadius * (1 - hNorm);

      // Golden-angle spiral + jitter for balanced distribution
      const theta = i * 2.399963229728653 + (rng() - 0.5) * 0.35;
      const branchLength = (0.18 + 0.14 * rng()) * (1 - 0.45 * hNorm);
      const branchRadius = branchLength * (0.38 + 0.12 * rng());

      const branch = new THREE.Mesh(unitBranchGeo, branchMaterial);
      branch.scale.set(branchRadius, branchLength, branchRadius);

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

    this.coneGroup.add(this.branchGroup);
    this.group.add(this.coneGroup);
  }

  /**
   * Builds a procedural recursive fractal pine tree using instanced woody stems
   * and needle clusters across 3 levels of branching (boughs -> sub-branches -> twigs).
   */
  private buildFractalFoliage(rng: () => number): void {
    const stemMatrices: THREE.Matrix4[] = [];
    const needleMatrices: THREE.Matrix4[] = [];

    const up = new THREE.Vector3(0, 1, 0);
    const dummyPos = new THREE.Vector3();
    const dummyScale = new THREE.Vector3();
    const dummyQuat = new THREE.Quaternion();

    const addSegment = (
      start: THREE.Vector3,
      dir: THREE.Vector3,
      length: number,
      radius: number,
      isNeedle: boolean,
    ): THREE.Vector3 => {
      const end = start.clone().addScaledVector(dir, length);
      dummyPos.copy(start).addScaledVector(dir, length * 0.5);
      dummyQuat.setFromUnitVectors(up, dir);
      dummyScale.set(radius, length, radius);
      const mat = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale);
      if (isNeedle) {
        needleMatrices.push(mat);
      } else {
        stemMatrices.push(mat);
      }
      return end;
    };

    const growBranch = (
      origin: THREE.Vector3,
      dir: THREE.Vector3,
      length: number,
      radius: number,
      depth: number,
    ): void => {
      const end = addSegment(origin, dir, length, radius, false);

      // Cloak the branch segment in lush pine needle clusters
      const needleClusters = depth === 0 ? 5 : depth === 1 ? 4 : 3;
      for (let c = 0; c < needleClusters; c++) {
        const t = (c + 0.35) / needleClusters;
        const clusterOrigin = origin.clone().addScaledVector(dir, length * t);
        const fanCount = depth === 0 ? 4 : 3;
        for (let f = 0; f < fanCount; f++) {
          const spreadAngle = (f / (fanCount - 1) - 0.5) * 1.3 + (rng() - 0.5) * 0.25;
          const sideAxis = new THREE.Vector3(-dir.z, 0, dir.x);
          if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
          sideAxis.normalize();

          const needleDir = dir
            .clone()
            .applyAxisAngle(up, spreadAngle)
            .applyAxisAngle(sideAxis, -0.25 - 0.2 * rng())
            .normalize();
          const needleLen = Math.max(0.045, length * (0.34 + 0.14 * rng()) * (1.1 - 0.35 * t));
          const needleRad = needleLen * (0.32 + 0.08 * rng());
          addSegment(clusterOrigin, needleDir, needleLen, needleRad, true);
        }
      }

      if (depth >= 2) {
        // Terminal needle tuft at twig tip
        addSegment(end, dir, length * 0.45, length * 0.16, true);
        return;
      }

      // Spawn recursive lateral sub-branches (fractal self-similarity)
      const pairs = depth === 0 ? 4 : 2;
      for (let p = 0; p < pairs; p++) {
        const frac = 0.22 + 0.68 * ((p + 0.3 * rng()) / pairs);
        const spawnPoint = origin.clone().addScaledVector(dir, length * frac);
        const scaleFactor = (1 - frac * 0.52) * (0.58 + 0.12 * rng());
        const childLength = length * scaleFactor;
        const childRadius = radius * 0.58;

        for (const sign of [-1, 1]) {
          const yaw = sign * (0.55 + 0.25 * rng());
          const pitch = 0.12 + 0.14 * rng();
          const sideAxis = new THREE.Vector3(-dir.z, 0, dir.x);
          if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
          sideAxis.normalize();

          const childDir = dir
            .clone()
            .applyAxisAngle(up, yaw)
            .applyAxisAngle(sideAxis, -pitch)
            .normalize();

          growBranch(spawnPoint, childDir, childLength, childRadius, depth + 1);
        }
      }

      // Continue main tip slightly upward
      const sideAxis = new THREE.Vector3(-dir.z, 0, dir.x);
      if (sideAxis.lengthSq() < 1e-4) sideAxis.set(1, 0, 0);
      sideAxis.normalize();
      const tipDir = dir.clone().applyAxisAngle(sideAxis, -0.15).normalize();
      growBranch(end, tipDir, length * 0.42, radius * 0.55, depth + 1);
    };

    // Generate whorls of primary boughs from bottom to top of the tree
    const whorls = 13;
    for (let w = 0; w < whorls; w++) {
      const hNorm = 0.03 + 0.91 * (w / (whorls - 1));
      const y = this.trunkHeight + hNorm * this.coneHeight;
      const maxRadiusAtY = this.coneRadius * (1 - hNorm * 0.92);
      const boughsInWhorl = Math.max(4, Math.round(9 - hNorm * 5));
      const whorlOffset = w * 1.15;

      for (let b = 0; b < boughsInWhorl; b++) {
        const theta = whorlOffset + (b / boughsInWhorl) * Math.PI * 2 + (rng() - 0.5) * 0.22;
        // Lower boughs droop slightly, upper boughs angle upward
        const upwardTilt = 0.06 + 0.38 * hNorm + (rng() - 0.5) * 0.08;
        const dir = new THREE.Vector3(Math.cos(theta), upwardTilt, Math.sin(theta)).normalize();

        const origin = new THREE.Vector3(0, y, 0);
        const boughLen = maxRadiusAtY * (0.78 + 0.18 * rng());
        const boughRadius = Math.max(0.008, 0.026 * (1 - 0.65 * hNorm));

        growBranch(origin, dir, boughLen, boughRadius, 0);
      }
    }

    // Crown tuft at the very top
    const topOrigin = new THREE.Vector3(0, this.trunkHeight + this.coneHeight * 0.9, 0);
    addSegment(topOrigin, up, this.coneHeight * 0.12, 0.07, true);

    // Build InstancedMesh for woody stems
    const stemGeo = new THREE.CylinderGeometry(0.45, 1.0, 1.0, 6);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x422a18,
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.2,
    });
    const stemInstanced = new THREE.InstancedMesh(stemGeo, stemMat, stemMatrices.length);
    stemInstanced.name = 'FractalStems';
    stemInstanced.castShadow = true;
    stemInstanced.receiveShadow = true;
    for (let i = 0; i < stemMatrices.length; i++) {
      const mat = stemMatrices[i];
      if (mat) stemInstanced.setMatrixAt(i, mat);
    }

    // Build InstancedMesh for pine needle clusters with subtle per-instance brightness variation
    const needleGeo = new THREE.ConeGeometry(1.0, 1.0, 5);
    const needleMat = new THREE.MeshStandardMaterial({
      color: 0x0f3b1e,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.25,
      flatShading: true,
    });
    const needleInstanced = new THREE.InstancedMesh(needleGeo, needleMat, needleMatrices.length);
    needleInstanced.name = 'FractalNeedles';
    needleInstanced.castShadow = true;
    needleInstanced.receiveShadow = true;
    const tempColor = new THREE.Color();
    for (let i = 0; i < needleMatrices.length; i++) {
      const mat = needleMatrices[i];
      if (!mat) continue;
      needleInstanced.setMatrixAt(i, mat);
      // Greyscale multiplier so Three.js material.color * instanceColor avoids double-tinting
      const shade = 0.7 + 0.5 * rng();
      tempColor.setRGB(shade, shade, shade);
      needleInstanced.setColorAt(i, tempColor);
    }

    this.fractalGroup.add(stemInstanced);
    this.fractalGroup.add(needleInstanced);
    this.group.add(this.fractalGroup);
  }

  private buildStarTopper(): THREE.Mesh {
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
    star.castShadow = true;
    star.receiveShadow = true;
    this.group.add(star);
    return star;
  }

  private buildLedStrand(rng: () => number): THREE.Line | null {
    const ledGeometry = new THREE.SphereGeometry(0.018, 12, 12);
    const hMin = 0.04;
    const hMax = 0.94;
    const deltaH = hMax - hMin;

    // Smooth deterministic draping variation so the strand hugs the tree organically
    // while allowing exact fixed-distance placement between consecutive LEDs.
    const phases = [
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
      rng() * Math.PI * 2,
    ] as const;

    const evalCurve = (u: number): Vec3 => {
      const turnAngle = u * this.helixTurns * Math.PI * 2;
      const hNoise =
        0.004 * Math.sin(turnAngle * 1.0 + phases[0]) +
        0.002 * Math.sin(turnAngle * 2.3 + phases[1]);
      const hNorm = Math.min(0.96, Math.max(0.02, hMin + deltaH * u + hNoise));

      const y = this.trunkHeight + hNorm * this.coneHeight;
      const surfaceRadius = this.coneRadius * (1 - hNorm);

      const radialNoise =
        0.008 * Math.sin(turnAngle * 1.5 + phases[2]) +
        0.004 * Math.sin(turnAngle * 3.1 + phases[3]);
      const r = Math.max(0.03, surfaceRadius + 0.015 + radialNoise);

      const angle = turnAngle + 0.03 * Math.sin(u * Math.PI * 4 + phases[4]);
      return [r * Math.cos(angle), y, r * Math.sin(angle)];
    };

    const distanceBetween = (a: Vec3, b: Vec3): number =>
      Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

    const positions: Vec3[] = [];
    let finalU = 0;

    if (this.ledCount === 1) {
      positions.push(evalCurve(0));
    } else if (this.ledCount >= 2) {
      const sampleCount = Math.max(2048, this.ledCount * 32);
      const samples: Vec3[] = new Array<Vec3>(sampleCount + 1);
      let totalArcLength = 0;
      for (let i = 0; i <= sampleCount; i++) {
        const pt = evalCurve(i / sampleCount);
        samples[i] = pt;
        if (i > 0) {
          totalArcLength += distanceBetween(samples[i - 1]!, pt);
        }
      }

      // Walk the curve placing each LED at exact 3D Euclidean distance `spacing` from the previous.
      const traceStrand = (spacing: number): { pts: Vec3[]; endU: number } | null => {
        const first = samples[0]!;
        const pts: Vec3[] = [first];
        let cur = first;
        let prevU = 0;
        let idx = 1;

        for (let k = 1; k < this.ledCount; k++) {
          while (idx <= sampleCount && distanceBetween(cur, samples[idx]!) < spacing) {
            idx++;
          }
          if (idx > sampleCount) {
            return null;
          }

          let lo = Math.max(prevU, (idx - 1) / sampleCount);
          let hi = idx / sampleCount;
          for (let iter = 0; iter < 20; iter++) {
            const mid = (lo + hi) * 0.5;
            if (distanceBetween(cur, evalCurve(mid)) < spacing) {
              lo = mid;
            } else {
              hi = mid;
            }
          }

          prevU = (lo + hi) * 0.5;
          cur = evalCurve(prevU);
          pts.push(cur);
        }

        return { pts, endU: prevU };
      };

      // Binary search for the largest uniform spacing that fits all LEDs on the strand.
      let lo = 0;
      let hi = totalArcLength / (this.ledCount - 1);
      for (let iter = 0; iter < 40; iter++) {
        const mid = (lo + hi) * 0.5;
        if (traceStrand(mid) !== null) {
          lo = mid;
        } else {
          hi = mid;
        }
      }

      const solved = traceStrand(lo);
      if (solved) {
        positions.push(...solved.pts);
        finalU = solved.endU;
      }
    }

    for (let id = 0; id < positions.length; id++) {
      const pos = positions[id]!;
      this.ledPositions.set(id, pos);

      const material = new THREE.MeshBasicMaterial({
        color: this.getDecorativeColor(id, 0, true),
      });
      const mesh = new THREE.Mesh(ledGeometry, material);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.userData = { ledId: id };

      this.ledMeshes.push(mesh);
      this.ledGroup.add(mesh);
    }

    let wire: THREE.Line | null = null;
    if (positions.length >= 2) {
      const wireSegments = Math.max(this.ledCount * 4, 256);
      const wirePoints: THREE.Vector3[] = [];
      for (let i = 0; i <= wireSegments; i++) {
        const [x, y, z] = evalCurve((i / wireSegments) * finalU);
        wirePoints.push(new THREE.Vector3(x, y, z));
      }
      const wireGeometry = new THREE.BufferGeometry().setFromPoints(wirePoints);
      const wireMaterial = new THREE.LineBasicMaterial({
        color: 0x0d2b16,
        transparent: true,
        opacity: 0.65,
      });
      wire = new THREE.Line(wireGeometry, wireMaterial);
      wire.name = 'StrandWire';
      this.ledGroup.add(wire);
    }

    this.group.add(this.ledGroup);
    return wire;
  }

  public getTreeStyle(): TreeStyle {
    return this.currentStyle;
  }

  public setTreeStyle(style: TreeStyle): void {
    this.currentStyle = style;
    this.fractalGroup.visible = style === 'fractal';
    this.coneGroup.visible = style === 'cone';
  }

  public getLedMode(): LedMode {
    return this.currentLedMode;
  }

  public setLedMode(mode: LedMode): void {
    this.currentLedMode = mode;
    this.ledStateDirty = true;
    this.updateDecorativeAnimation(0);
  }

  public setOrnamentsVisible(visible: boolean): void {
    this.ornaments.group.visible = visible;
    if (visible) {
      this.ornaments.syncLedColors(this.ledMeshes, this.currentLedMode === 'off');
    }
  }

  public setStarVisible(visible: boolean): void {
    this.starMesh.visible = visible;
  }

  public setStrandWireVisible(visible: boolean): void {
    if (this.strandWire) {
      this.strandWire.visible = visible;
    }
  }

  /**
   * Computes a festive color for LED `id` at elapsed time `timeSec`.
   * Writes into `target` to avoid per-frame allocations when called in the render loop.
   */
  public getDecorativeColor(
    id: number,
    timeSec: number,
    animate = true,
    target = new THREE.Color(),
  ): THREE.Color {
    const baseHex = LED_PALETTE[id % LED_PALETTE.length] ?? 0xfff5d6;
    target.setHex(baseHex);

    if (!animate) {
      return target.multiplyScalar(1.35);
    }

    // Distinct multi-frequency twinkle: each LED cycles between near-dark (0.06)
    // and a bright HDR flash (2.2), with an occasional warm-white sparkle peak.
    const speed = 2.4 + (id % 7) * 0.45;
    const phase = id * 1.93;
    const primaryWave = 0.5 + 0.5 * Math.sin(timeSec * speed + phase);
    const secondaryWave = 0.5 + 0.5 * Math.cos(timeSec * (speed * 1.63) - id * 0.77);

    // Sharpen the curve so bulbs spend time dim and pop brightly when twinkling
    const pulse = Math.pow(primaryWave * 0.7 + secondaryWave * 0.3, 2.6);
    const intensity = 0.06 + 2.15 * pulse;
    target.multiplyScalar(intensity);

    if (pulse > 0.86) {
      const sparkle = (pulse - 0.86) / 0.14;
      target.lerp(SPARKLE_WHITE, sparkle * 0.55);
    }

    return target;
  }

  /**
   * Updates LED colors and bulb scale according to the active `LedMode` ('twinkle' | 'steady' | 'off').
   */
  public updateDecorativeAnimation(timeSec: number): void {
    const isOff = this.currentLedMode === 'off';
    const animate = this.currentLedMode === 'twinkle';

    if (!animate && !this.ledStateDirty) {
      return;
    }

    for (let id = 0; id < this.ledMeshes.length; id++) {
      const mesh = this.ledMeshes[id];
      if (!mesh) continue;
      if (isOff) {
        mesh.material.color.setHex(0x11161b);
        mesh.scale.setScalar(0.85);
      } else {
        const color = this.getDecorativeColor(id, timeSec, animate, mesh.material.color);
        if (animate) {
          const luma = Math.max(color.r, color.g, color.b);
          const scale = 0.68 + Math.min(1.45, luma * 0.38);
          mesh.scale.setScalar(scale);
        } else {
          mesh.scale.setScalar(1.0);
        }
      }
    }

    if (this.ornaments.group.visible) {
      this.ornaments.syncLedColors(this.ledMeshes, isOff);
    }
    this.ledStateDirty = false;
  }

  /**
   * Releases all GPU geometries and materials owned by this tree.
   */
  public dispose(): void {
    this.ornaments.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) materials.add(mat);
        } else {
          materials.add(obj.material);
        }
      }
    });

    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
  }
}
