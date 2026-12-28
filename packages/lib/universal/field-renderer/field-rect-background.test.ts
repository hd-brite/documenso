import { colord } from 'colord';
import { describe, expect, it } from 'vitest';

import { DEFAULT_RECT_BACKGROUND } from '../../../ui/lib/recipient-colors';

describe('DEFAULT_RECT_BACKGROUND', () => {
  it('lets the document text under a field box be read', () => {
    const color = colord(DEFAULT_RECT_BACKGROUND);

    expect(color.isValid()).toBe(true);
    expect(color.alpha()).toBeLessThanOrEqual(0.2);
  });
});
