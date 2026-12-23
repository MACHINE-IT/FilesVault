import { z } from 'zod';

/** A MongoDB ObjectId as a 24-character hex string. Validate before it reaches a query. */
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export type ObjectIdString = z.infer<typeof objectIdSchema>;
