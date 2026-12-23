import * as z from 'zod';

import { actionableShape } from '../Actionable.js';
import { PlainTextSchema } from '../text/PlainText.js';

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
	.superRefine((element, ctx) => {
		if (element.minValue === undefined || element.maxValue === undefined) {
			return;
		}

		if (element.maxValue - element.minValue + 1 > 100) {
			ctx.addIssue({
				code: 'custom',
				message: 'Linear scale cannot contain more than 100 points',
				path: ['maxValue'],
			});
		}
	});

export type LinearScaleElement = z.infer<typeof LinearScaleElementSchema>;
