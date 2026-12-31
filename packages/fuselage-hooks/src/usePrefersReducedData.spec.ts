import { withMatchMediaMock } from '../mocks/withMatchMediaMock.js';
import { renderHook } from './testing.js';
import { usePrefersReducedData } from './usePrefersReducedData.js';

const setViewport = withMatchMediaMock();

it('should return false on the initial call', () => {
	const { result } = renderHook(() => usePrefersReducedData());

	expect(result.current).toBe(false);
});

it('should returns true with matchMedia mocked', () => {
	setViewport({
		'prefers-reduced-data': 'reduce',
	});

	const { result } = renderHook(() => usePrefersReducedData());

	expect(result.current).toBe(true);
});
