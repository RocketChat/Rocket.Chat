import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

export const LinearScaleElementSchema = z.object({
	type: z.literal('linear_scale'),
	minValue: z.number().optional(),
	// TODO: The maximum length of the LinearScaleElement is not specified in the specification. We should set a reasonable value for it to prevent potential issues with very large numbers.
	maxValue: z.number().optional(),
	initialValue: z.number().optional(),
	preLabel: PlainTextSchema.optional(),
	postLabel: PlainTextSchema.optional(),
	...actionableShape,
});

export type LinearScaleElement = z.infer<typeof LinearScaleElementSchema>;
