import { z } from 'zod';

export const FOLDER_CATEGORIES = [
  'medical',
  'vehicle',
  'property',
  'education',
  'finance',
  'insurance',
  'personal',
  'custom',
] as const;

export const folderCategorySchema = z.enum(FOLDER_CATEGORIES);
export type FolderCategory = z.infer<typeof folderCategorySchema>;

const optionalText = z.string().trim().min(1).max(100).optional();

/**
 * Allowlisted metadata fields per folder category. Schemas are strict: unknown fields are rejected.
 * Never add Aadhaar or PAN number fields here.
 */
export const categoryMetadataSchemas = {
  medical: z.strictObject({ patientName: optionalText }),
  vehicle: z.strictObject({ vehicleNumber: optionalText, policyNumber: optionalText }),
  property: z.strictObject({ propertyName: optionalText }),
  education: z.strictObject({ institution: optionalText }),
  finance: z.strictObject({ institution: optionalText }),
  insurance: z.strictObject({ policyNumber: optionalText, provider: optionalText }),
  personal: z.strictObject({}),
  custom: z.strictObject({}),
} as const satisfies Record<FolderCategory, z.ZodType>;

export function metadataSchemaFor(category: FolderCategory) {
  // eslint-disable-next-line security/detect-object-injection -- `category` is a closed enum type
  return categoryMetadataSchemas[category];
}
