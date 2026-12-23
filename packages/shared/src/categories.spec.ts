import { describe, expect, it } from 'vitest';
import { FOLDER_CATEGORIES, metadataSchemaFor } from './categories.js';
import { objectIdSchema } from './ids.js';

describe('category metadata schemas', () => {
  it('accepts allowlisted fields', () => {
    const result = metadataSchemaFor('vehicle').safeParse({ vehicleNumber: 'RJ14 AB 1234' });
    expect(result.success).toBe(true);
  });

  it('rejects unknown fields', () => {
    const result = metadataSchemaFor('vehicle').safeParse({ vehicleNumber: 'x', aadhaar: '1' });
    expect(result.success).toBe(false);
  });

  it('has a schema for every category', () => {
    for (const category of FOLDER_CATEGORIES) {
      expect(metadataSchemaFor(category).safeParse({}).success).toBe(true);
    }
  });
});

describe('objectIdSchema', () => {
  it('accepts a 24-char hex id and rejects operators and other strings', () => {
    expect(objectIdSchema.safeParse('507f1f77bcf86cd799439011').success).toBe(true);
    expect(objectIdSchema.safeParse('{"$ne":null}').success).toBe(false);
    expect(objectIdSchema.safeParse({ $ne: null }).success).toBe(false);
  });
});
