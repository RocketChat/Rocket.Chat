import type * as z from 'zod';

/** For a required key whose type admits `undefined`: the key may be left out, as the TypeScript type allows. */
export const keyMayBeMissing = <T extends z.ZodType>(schema: T): T => schema.optional() as unknown as T;
