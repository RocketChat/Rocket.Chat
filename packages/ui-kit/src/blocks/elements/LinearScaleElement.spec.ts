import { LinearScaleElementSchema } from './LinearScaleElement.js';

describe('LinearScaleElementSchema', () => {
	const validElement = (extra: object = {}) => ({
		type: 'linear_scale',
		appId: 'app-id',
		blockId: 'block-id',
		actionId: 'action-id',
		...extra,
	});

	it.each([
		['100 points', { minValue: 0, maxValue: 99 }],
		['100 points with negative minimum', { minValue: -50, maxValue: 49 }],
		['1 point', { minValue: 5, maxValue: 5 }],
		['only minimum value', { minValue: 0 }],
		['only maximum value', { maxValue: 100 }],
		['both bounds omitted', {}],
	])('accepts %s', (_, extra) => {
		expect(LinearScaleElementSchema.safeParse(validElement(extra)).success).toBe(true);
	});

	it.each([
		['101 points', { minValue: 0, maxValue: 100 }],
		['101 points with negative minimum', { minValue: -50, maxValue: 50 }],
	])('rejects %s', (_, extra) => {
		const result = LinearScaleElementSchema.safeParse(validElement(extra));

		expect(result).toMatchObject({
			success: false,
			error: {
				issues: expect.arrayContaining([
					expect.objectContaining({
						path: ['maxValue'],
						message: 'Linear scale cannot contain more than 100 points',
					}),
				]),
			},
		});
	});
});
