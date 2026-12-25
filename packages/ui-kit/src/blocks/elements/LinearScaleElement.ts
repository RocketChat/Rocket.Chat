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
		const minValue = element.minValue ?? 0;
		const maxValue = element.maxValue ?? 10;

		if (minValue > maxValue) {
			ctx.addIssue({
				code: 'custom',
				message: 'Linear scale minimum value cannot exceed maximum value',
				path: ['minValue'],
			});

			return;
		}

		if (maxValue - minValue + 1 > 100) {
			ctx.addIssue({
				code: 'custom',
				message: 'Linear scale cannot contain more than 100 points',
				path: ['maxValue'],
			});
		}
	});

export type LinearScaleElement = z.infer<typeof LinearScaleElementSchema>;
