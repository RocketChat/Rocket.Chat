import { renderHook } from '@testing-library/react';

import { useOnElementResize } from './useOnElementResize';

const observers: { callback: () => void; disconnect: jest.Mock }[] = [];

beforeAll(() => {
	window.ResizeObserver = class implements ResizeObserver {
		disconnect = jest.fn();

		constructor(callback: ResizeObserverCallback) {
			observers.push({ callback: () => callback([], this), disconnect: this.disconnect });
		}

		observe() {
			// the spec triggers the callback itself
		}

		unobserve() {
			// the spec triggers the callback itself
		}
	};
});

afterEach(() => {
	observers.length = 0;
});

it('disconnects the observer with the cleanup the ref returns', () => {
	const { result } = renderHook(() => useOnElementResize(jest.fn()));

	const cleanup = result.current(document.createElement('div'));
	expect(typeof cleanup).toBe('function');
	if (typeof cleanup === 'function') cleanup();

	expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
});

it('calls onResize only when the size changed', () => {
	const onResize = jest.fn();
	const { result } = renderHook(() => useOnElementResize(onResize));
	const node = document.createElement('div');
	result.current(node);

	observers[0].callback();
	expect(onResize).not.toHaveBeenCalled();

	jest.spyOn(node, 'clientWidth', 'get').mockReturnValue(100);
	observers[0].callback();
	expect(onResize).toHaveBeenCalledTimes(1);
});
