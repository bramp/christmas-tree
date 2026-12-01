import { describe, expect, it } from 'vitest';
import { ChristmasTree } from './christmasTree.js';

describe('ChristmasTree', () => {
  it('generates 128 LEDs with deterministic 3D ground-truth coordinates', () => {
    const treeA = new ChristmasTree({ seed: 42 });
    const treeB = new ChristmasTree({ seed: 42 });

    expect(treeA.ledPositions.size).toBe(128);
    expect(treeA.ledMeshes).toHaveLength(128);
    expect(treeA.branchGroup.children).toHaveLength(40);

    const firstA = treeA.ledPositions.get(0);
    const firstB = treeB.ledPositions.get(0);
    const lastA = treeA.ledPositions.get(127);

    expect(firstA).toBeDefined();
    expect(firstA).toEqual(firstB);
    expect(lastA).toBeDefined();

    // Bottom LED should be lower and further from the central Y axis than the top LED
    if (firstA && lastA) {
      expect(firstA[1]).toBeLessThan(lastA[1]);
      const rFirst = Math.hypot(firstA[0], firstA[2]);
      const rLast = Math.hypot(lastA[0], lastA[2]);
      expect(rFirst).toBeGreaterThan(rLast);
    }
  });

  it('spaces consecutive LEDs at a fixed 3D distance from bottom to top', () => {
    const tree = new ChristmasTree({ seed: 1337 });
    const distances: number[] = [];

    for (let id = 0; id < tree.ledMeshes.length - 1; id++) {
      const a = tree.ledPositions.get(id);
      const b = tree.ledPositions.get(id + 1);
      expect(a).toBeDefined();
      expect(b).toBeDefined();
      if (a && b) {
        distances.push(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
      }
    }

    expect(distances.length).toBe(127);
    const expectedSpacing = distances[0]!;
    expect(expectedSpacing).toBeGreaterThan(0.05);

    for (const d of distances) {
      expect(d).toBeCloseTo(expectedSpacing, 5);
    }
  });

  it('updates decorative LED colors over time and supports toggling styles, LEDs, and ornaments', () => {
    const tree = new ChristmasTree({ ledCount: 8, branchCount: 4, ornamentCount: 6 });
    expect(tree.getTreeStyle()).toBe('fractal');
    expect(tree.fractalGroup.visible).toBe(true);
    expect(tree.coneGroup.visible).toBe(false);
    expect(tree.ornaments.baubleMeshes).toHaveLength(6);

    tree.setTreeStyle('cone');
    expect(tree.getTreeStyle()).toBe('cone');
    expect(tree.fractalGroup.visible).toBe(false);
    expect(tree.coneGroup.visible).toBe(true);

    const initialHex = tree.ledMeshes[0]?.material.color.getHex();
    tree.updateDecorativeAnimation(1.25);
    const updatedHex = tree.ledMeshes[0]?.material.color.getHex();

    expect(initialHex).toBeDefined();
    expect(updatedHex).toBeDefined();
    expect(updatedHex).not.toBe(initialHex);

    // Steady mode should keep LED color and scale constant over time
    tree.setLedMode('steady');
    const steadyHex0 = tree.ledMeshes[0]?.material.color.getHex();
    tree.updateDecorativeAnimation(3.5);
    const steadyHex1 = tree.ledMeshes[0]?.material.color.getHex();
    expect(steadyHex0).toBe(steadyHex1);
    expect(tree.ledMeshes[0]?.scale.x).toBe(1.0);

    // Ornaments bind nearby LEDs for fast analytical mirror reflections
    expect(tree.ornaments.getBoundLedCount(0)).toBeGreaterThan(0);
    expect(tree.ornaments.baubleMeshes[0]?.material.clearcoat).toBe(1.0);

    tree.setLedMode('off');
    expect(tree.ledMeshes[0]?.material.color.getHex()).toBe(0x11161b);

    tree.setOrnamentsVisible(false);
    expect(tree.ornaments.group.visible).toBe(false);
  });
});
