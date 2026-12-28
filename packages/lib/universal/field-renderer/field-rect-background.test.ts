import { colord } from 'colord';
import { describe, expect, it } from 'vitest';

import {
  FIELD_ROOT_CONTAINER_CLASS_NAME,
  FIELD_ROOT_CONTAINER_PROBE_CLASS_NAME,
} from '../../../ui/lib/field-root-container-classes';
import { DEFAULT_RECT_BACKGROUND } from '../../../ui/lib/recipient-colors';

describe('field box background', () => {
  it('is 20% white, so the document text under a box can be read', () => {
    expect(colord(DEFAULT_RECT_BACKGROUND).toRgb()).toEqual({ r: 255, g: 255, b: 255, a: 0.2 });
  });

  // The signing page reads the box colour from these classes, not from DEFAULT_RECT_BACKGROUND.
  it.each([
    FIELD_ROOT_CONTAINER_CLASS_NAME,
    FIELD_ROOT_CONTAINER_PROBE_CLASS_NAME,
  ])('is 20%% white on the signing page classes', (className) => {
    expect(className.split(' ').filter((name) => name.startsWith('bg-'))).toEqual(['bg-white/20']);
  });
});
