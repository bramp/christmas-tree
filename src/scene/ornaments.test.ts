import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../types/core.js';
import { MAX_REFLECTED_LEDS, TreeOrnaments } from './ornaments.js';

describe('TreeOrnaments', () => {
  it('binds up to MAX_REFLECTED_LEDS nearest LEDs per bauble', () => {
    const ledPositions = new Map<number, Vec3>();
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2;
      const y = 0.4 + (i / 40) * 1.8;
      const r = 0.65 * (1 - i / 45);
      ledPositions.set(i, [r * Math.cos(angle), y, r * Math.sin(angle)]);
    }

    const ornaments = new TreeOrnaments({ count: 6, ledPositions, seed: 99 });
    expect(ornaments.baubleMeshes).toHaveLength(6);

    for (let i = 0; i < 6; i++) {
      const bound = ornaments.getBoundLedCount(i);
      expect(bound).toBeGreaterThan(0);
      expect(bound).toBeLessThanOrEqual(MAX_REFLECTED_LEDS);
    }

    ornaments.dispose();
  });

  it('syncs live LED colors into reflection uniforms and zeroes them when off', () => {
    const ledPositions = new Map<number, Vec3>([
      [0, [0.5, 1.0, 0.0]],
      [1, [-0.5, 1.0, 0.0]],
      [2, [0.0, 1.0, 0.5]],
      [3, [0.0, 1.0, -0.5]],
    ]);

    const geo = new THREE.SphereGeometry(0.018, 8, 8);
    const ledMeshes = Array.from({ length: 4 }, (_, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: i === 0 ? 0xff0000 : 0x00ff00 });
      return new THREE.Mesh(geo, mat);
    });

    const ornaments = new TreeOrnaments({ count: 2, ledPositions, seed: 7 });
    ornaments.syncLedColors(ledMeshes, false);

    const colorsOn = ornaments.getReflectedLedColors(0);
    const hasNonZero = colorsOn.some((c) => c.lengthSq() > 0);
    expect(hasNonZero).toBe(true);

    ornaments.syncLedColors(ledMeshes, true);
    const colorsOff = ornaments.getReflectedLedColors(0);
    for (const c of colorsOff) {
      expect(c.x).toBe(0);
      expect(c.y).toBe(0);
      expect(c.z).toBe(0);
    }

    ornaments.dispose();
    geo.dispose();
    for (const m of ledMeshes) m.material.dispose();
  });
});
