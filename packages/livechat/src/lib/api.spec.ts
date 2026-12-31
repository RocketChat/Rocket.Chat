import { enUS } from 'date-fns/locale/en-US';
import i18next from 'i18next';

import { normalizeQueueAlert } from './api';
import { getDateFnsLocale } from './locale';

jest.mock('i18next', () => ({
	__esModule: true,
	default: {
		t: jest.fn((key: string, options?: Record<string, unknown>) => `${key}:${JSON.stringify(options ?? {})}`),
	},
}));

jest.mock('./locale', () => ({
	getDateFnsLocale: jest.fn(),
}));

describe('normalizeQueueAlert', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers();
		jest.mocked(getDateFnsLocale).mockResolvedValue(enUS);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('returns undefined when queueInfo is missing', async () => {
		await expect(normalizeQueueAlert(undefined)).resolves.toBeUndefined();
	});

	it('returns false when spot is not positive', async () => {
		await expect(normalizeQueueAlert({ spot: 0, estimatedWaitTimeSeconds: 30 })).resolves.toBe(false);
	});

	it('returns the spot-only translation when estimatedWaitTimeSeconds is missing', async () => {
		const result = await normalizeQueueAlert({ spot: 2 });

		expect(i18next.t).toHaveBeenCalledWith('your_spot_is_spot', { spot: 2 });
		expect(result).toBe('your_spot_is_spot:{"spot":2}');
	});

	it.each([
		{ seconds: 10, expectedWaitTime: 'less than a minute' },
		{ seconds: 120, expectedWaitTime: '2 minutes' },
	])('adds $seconds seconds to current time regardless of wall-clock seconds', async ({ seconds, expectedWaitTime }) => {
		jest.setSystemTime(new Date('2026-01-01T12:00:55.000Z'));

		const result = await normalizeQueueAlert({ spot: 2, estimatedWaitTimeSeconds: seconds });
		const expected = JSON.stringify({ spot: 2, estimatedWaitTime: expectedWaitTime });

		expect(i18next.t).toHaveBeenCalledWith('your_spot_is_spot_estimated_wait_time_estimatedwai', {
			spot: 2,
			estimatedWaitTime: expectedWaitTime,
		});
		expect(result).toBe(`your_spot_is_spot_estimated_wait_time_estimatedwai:${expected}`);
	});
});
