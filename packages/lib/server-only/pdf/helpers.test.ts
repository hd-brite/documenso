import { FieldType } from '@prisma/client';
import { describe, expect, it } from 'vitest';

import { ZEnvelopeFieldAndMetaSchema } from '../../types/field-meta';
import { parseFieldMetaFromPlaceholder } from './helpers';

describe('parseFieldMetaFromPlaceholder', () => {
  it('gives a checkbox placeholder with properties one unchecked option', () => {
    const fieldMeta = parseFieldMetaFromPlaceholder({ required: 'false' }, FieldType.CHECKBOX);

    const parsed = ZEnvelopeFieldAndMetaSchema.parse({ type: FieldType.CHECKBOX, fieldMeta });

    expect(parsed.fieldMeta).toMatchObject({
      type: 'checkbox',
      required: false,
      values: [{ id: 1, checked: false, value: '' }],
    });
  });

  it('adds no options to other field types', () => {
    const fieldMeta = parseFieldMetaFromPlaceholder({ required: 'true', label: 'Company' }, FieldType.TEXT);

    expect(fieldMeta).toEqual({ type: 'text', required: true, label: 'Company' });
  });
});
