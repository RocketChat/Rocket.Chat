import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useFormatDuration } from './useFormatDuration';

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		Chat_duration_days: { one: '{{count}} day', other: '{{count}} days' },
		Chat_duration_hours: { one: '{{count}} hour', other: '{{count}} hours' },
		Chat_duration_minutes: { one: '{{count}} minute', other: '{{count}} minutes' },
		Chat_duration_seconds: { one: '{{count}} second', other: '{{count}} seconds' },
	})
	.build();

describe('useFormatDuration', () => {
	it('formats zero and subsecond durations', () => {
		const { result } = renderHook(() => useFormatDuration(), { wrapper: appRoot });

		expect(result.current(0)).toBe('');
		expect(result.current(0.5)).toBe('0.5 seconds');
	});

	it('formats exact durations without trailing separators', () => {
		const { result } = renderHook(() => useFormatDuration(), { wrapper: appRoot });

		expect(result.current(120)).toBe('2 minutes');
		expect(result.current(3600)).toBe('1 hour');
	});

	it('formats mixed duration values', () => {
		const { result } = renderHook(() => useFormatDuration(), { wrapper: appRoot });

		expect(result.current(90061.5)).toBe('1 day, 1 hour, 1 minute, 1.5 seconds');
	});
});
