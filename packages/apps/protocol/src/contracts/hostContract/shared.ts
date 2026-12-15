import { z } from 'zod';

/** A reference to a record by its id. */
export const Ref = z.looseObject({ id: z.string() });
