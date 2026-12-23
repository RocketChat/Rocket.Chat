import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

const MAX_LINEAR_SCALE_POINTS = 100;

export const LinearScaleElementSchema = z
	.object({
		type: z.literal('linear_scale'),
		minValue: z.number().optional(),
		maxValue: z.number().optional(),
		initialValue: z.number().optional(),
		preLabel: PlainTextSchema.optional(),
		postLabel: PlainTextSchema.optional(),
		...actionableShape,
	})
	.refine(({ minValue = 0, maxValue = 10 }) => maxValue - minValue + 1 <= MAX_LINEAR_SCALE_POINTS, {
		message: `A linear scale can have at most ${MAX_LINEAR_SCALE_POINTS} choices.`,
		path: ['maxValue'],
	});

export type LinearScaleElement = z.infer<typeof LinearScaleElementSchema>;
