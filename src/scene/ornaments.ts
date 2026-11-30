import * as THREE from 'three';
import type { Vec3 } from '../types/core.js';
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
  /** Ground-truth 3D LED positions used for real-time analytical mirror reflections */
  ledPositions?: Map<number, Vec3>;
  /** Deterministic PRNG seed (default: 2026) */
  seed?: number;
}

/** Number of nearest LEDs reflected analytically per bauble in the fragment shader */
export const MAX_REFLECTED_LEDS = 10;

interface BaubleReflectionBinding {
  ledIds: number[];
  colorUniforms: THREE.Vector3[];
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

  private readonly coneHeight: number;
  private readonly coneRadius: number;
  private readonly trunkHeight: number;
  private readonly count: number;
  private readonly reflectionBindings: BaubleReflectionBinding[];

  public constructor(options: OrnamentsOptions = {}) {
    this.coneHeight = options.coneHeight ?? 2.0;
    this.coneRadius = options.coneRadius ?? 0.7;
    this.trunkHeight = options.trunkHeight ?? 0.35;
    this.count = options.count ?? 18;
    const rng = createSeededRandom(options.seed ?? 2026);

    this.group = new THREE.Group();
    this.group.name = 'Ornaments';
    this.baubleMeshes = [];
    this.reflectionBindings = [];

    this.buildBaubles(rng, options.ledPositions);
  }

  private buildBaubles(rng: () => number, ledPositions?: Map<number, Vec3>): void {
    const unitSphereGeometry = new THREE.SphereGeometry(1, 28, 28);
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
      const baubleCenter = new THREE.Vector3(x, y - baubleRadius * 0.25, z);

      const colorHex = BAUBLE_COLORS[i % BAUBLE_COLORS.length] ?? 0xff1744;

      const { ledIds, posUniforms, colorUniforms } = this.selectNearestLeds(
        baubleCenter,
        ledPositions,
      );
      this.reflectionBindings.push({ ledIds, colorUniforms });

      const material = this.createReflectiveBaubleMaterial(
        colorHex,
        posUniforms,
        colorUniforms,
        ledIds.length,
      );

      const holder = new THREE.Group();
      holder.position.copy(baubleCenter);

      const bauble = new THREE.Mesh(unitSphereGeometry, material);
      bauble.scale.setScalar(baubleRadius);
      bauble.castShadow = true;
      bauble.receiveShadow = true;
      holder.add(bauble);

      // Gold hanger cap on top of each bauble (unscaled sibling in holder)
      const cap = new THREE.Mesh(capGeometry, capMaterial);
      cap.position.y = baubleRadius;
      holder.add(cap);

      this.baubleMeshes.push(bauble);
      this.group.add(holder);
    }
  }

  /**
   * Selects up to `MAX_REFLECTED_LEDS` nearest LEDs to a bauble, prioritizing
   * LEDs on the outward-facing side of the tree so mirror glints are unobstructed.
   */
  private selectNearestLeds(
    baubleCenter: THREE.Vector3,
    ledPositions?: Map<number, Vec3>,
  ): {
    ledIds: number[];
    posUniforms: THREE.Vector3[];
    colorUniforms: THREE.Vector3[];
  } {
    const posUniforms: THREE.Vector3[] = [];
    const colorUniforms: THREE.Vector3[] = [];
    const ledIds: number[] = [];

    if (ledPositions && ledPositions.size > 0) {
      const outward = new THREE.Vector3(baubleCenter.x, 0, baubleCenter.z).normalize();
      const candidates: Array<{ id: number; pos: Vec3; distSq: number }> = [];

      for (const [id, pos] of ledPositions.entries()) {
        const dx = pos[0] - baubleCenter.x;
        const dy = pos[1] - baubleCenter.y;
        const dz = pos[2] - baubleCenter.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 1e-6) continue;

        // Skip LEDs buried deep on the opposite side of the tree trunk
        const invDist = 1 / Math.sqrt(distSq);
        const facing = (dx * outward.x + dz * outward.z) * invDist;
        if (facing < -0.45 && distSq > 0.12) continue;

        candidates.push({ id, pos, distSq });
      }

      candidates.sort((a, b) => a.distSq - b.distSq);
      const chosen = candidates.slice(0, MAX_REFLECTED_LEDS);
      for (const c of chosen) {
        ledIds.push(c.id);
        posUniforms.push(new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]));
        colorUniforms.push(new THREE.Vector3(0, 0, 0));
      }
    }

    while (posUniforms.length < MAX_REFLECTED_LEDS) {
      posUniforms.push(new THREE.Vector3(0, 0, 0));
      colorUniforms.push(new THREE.Vector3(0, 0, 0));
    }

    return { ledIds, posUniforms, colorUniforms };
  }

  /**
   * Creates a glossy clearcoat metallic material with an injected analytical
   * spherical-mirror reflection pass for the nearest live LEDs. This delivers
   * crisp, real-time LED reflections at 60+ fps with zero CubeCamera overhead.
   */
  private createReflectiveBaubleMaterial(
    colorHex: number,
    ledPositions: THREE.Vector3[],
    ledColors: THREE.Vector3[],
    ledCount: number,
  ): THREE.MeshPhysicalMaterial {
    const material = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.1,
      metalness: 0.85,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      envMapIntensity: 1.8,
    });

    material.customProgramCacheKey = () => 'bauble-analytical-led-reflections-v2';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uOrnamentsMatrixWorld = { value: this.group.matrixWorld };
      shader.uniforms.uLedPositions = { value: ledPositions };
      shader.uniforms.uLedColors = { value: ledColors };
      shader.uniforms.uLedCount = { value: ledCount };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vBaubleWorldPos;
varying vec3 vBaubleCenterWorld;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
vBaubleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vBaubleCenterWorld = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
#define MAX_REFLECTED_LEDS ${MAX_REFLECTED_LEDS}
varying vec3 vBaubleWorldPos;
varying vec3 vBaubleCenterWorld;
uniform mat4 uOrnamentsMatrixWorld;
uniform vec3 uLedPositions[MAX_REFLECTED_LEDS];
uniform vec3 uLedColors[MAX_REFLECTED_LEDS];
uniform int uLedCount;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `{
  vec3 N = normalize(vBaubleWorldPos - vBaubleCenterWorld);
  vec3 V = normalize(cameraPosition - vBaubleWorldPos);
  float NdotV = max(dot(N, V), 0.0);
  vec3 R = reflect(-V, N);
  float fresnel = 0.28 + 0.72 * pow(1.0 - NdotV, 3.0);

  vec3 ledReflection = vec3(0.0);
  for (int i = 0; i < MAX_REFLECTED_LEDS; i++) {
    if (i >= uLedCount) break;
    vec3 col = uLedColors[i];
    if (dot(col, col) < 0.0004) continue;

    vec3 ledWorldPos = (uOrnamentsMatrixWorld * vec4(uLedPositions[i], 1.0)).xyz;
    vec3 toLed = ledWorldPos - vBaubleWorldPos;
    float dist = length(toLed);
    vec3 L = toLed / max(dist, 0.001);

    if (dot(N, L) <= 0.0) continue;

    float proj = dot(toLed, R);
    if (proj > 0.0) {
      vec3 perp = toLed - R * proj;
      float perpDist = length(perp);

      float bulbRadius = 0.026;
      float core = smoothstep(bulbRadius * 1.65, bulbRadius * 0.35, perpDist);
      float halo = exp(-(perpDist * perpDist) / (0.0035 * max(dist, 0.22)));

      float atten = 1.0 / (0.08 + dist * dist * 2.0);
      vec3 tinted = mix(col, col * diffuseColor.rgb, 0.3);
      ledReflection += tinted * (core * 2.6 + halo * 0.45) * atten * fresnel;
    }
  }
  outgoingLight += ledReflection;
}
#include <opaque_fragment>`,
        );
    };

    return material;
  }

  /**
   * Copies live LED colors into each bauble's reflection uniform array.
   * Runs in microseconds on CPU with zero extra GPU render passes.
   */
  public syncLedColors(
    ledMeshes: readonly THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[],
    isOff: boolean,
  ): void {
    for (const binding of this.reflectionBindings) {
      for (let i = 0; i < binding.ledIds.length; i++) {
        const ledId = binding.ledIds[i];
        const target = binding.colorUniforms[i];
        if (ledId === undefined || !target) continue;
        if (isOff) {
          target.set(0, 0, 0);
        } else {
          const mesh = ledMeshes[ledId];
          if (mesh && mesh.visible) {
            const c = mesh.material.color;
            target.set(c.r, c.g, c.b);
          } else {
            target.set(0, 0, 0);
          }
        }
      }
    }
  }

  /**
   * Returns the number of LEDs bound for analytical reflection on bauble `index`.
   */
  public getBoundLedCount(index: number): number {
    return this.reflectionBindings[index]?.ledIds.length ?? 0;
  }

  /**
   * Returns a read-only view of the live RGB uniform colors for bauble `index` (for testing).
   */
  public getReflectedLedColors(index: number): readonly THREE.Vector3[] {
    return this.reflectionBindings[index]?.colorUniforms ?? [];
  }

  /**
   * Releases all GPU geometries and materials owned by the ornaments.
   */
  public dispose(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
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
