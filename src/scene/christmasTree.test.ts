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

  it('updates decorative LED colors over time', () => {
    const tree = new ChristmasTree({ ledCount: 8, branchCount: 4 });
    const initialHex = tree.ledMeshes[0]?.material.color.getHex();
    tree.updateDecorativeAnimation(1.25);
    const updatedHex = tree.ledMeshes[0]?.material.color.getHex();

    expect(initialHex).toBeDefined();
    expect(updatedHex).toBeDefined();
    expect(updatedHex).not.toBe(initialHex);
  });
});
