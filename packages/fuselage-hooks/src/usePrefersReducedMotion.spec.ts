import { withMatchMediaMock } from '../mocks/withMatchMediaMock.js';
import { renderHook } from './testing.js';
import { usePrefersReducedMotion } from './usePrefersReducedMotion.js';

const setViewport = withMatchMediaMock();

let container: HTMLDivElement | undefined;

beforeEach(() => {
	container = document.createElement('div');
	document.body.appendChild(container);
});

afterEach(() => {
	container?.remove();
	container = undefined;
});

it('returns false on the initial call', () => {
	const { result } = renderHook(() => usePrefersReducedMotion());

	expect(result.current).toBe(false);
});

it('should returns true with matchMedia mocked', () => {
	setViewport({
		'prefers-reduced-motion': 'reduce',
	});

	const { result } = renderHook(() => usePrefersReducedMotion());

	expect(result.current).toBe(true);
});
