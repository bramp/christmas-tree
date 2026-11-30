import { describe, expect, it } from 'vitest';
import { APP_TITLE } from './main.js';

describe('bootstrap', () => {
  it('exports application title', () => {
    expect(APP_TITLE).toBe('3D Christmas Tree Simulator');
  });
});
