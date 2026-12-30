import { debounce } from './debounce.js';

describe('debounce', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('runs once, with the latest arguments, after the calls stop', () => {
		const fn = jest.fn();
		const debounced = debounce(fn, 500);

		debounced('a');
		jest.advanceTimersByTime(499);
		debounced('b');
		jest.advanceTimersByTime(499);
		expect(fn).not.toHaveBeenCalled();

		jest.advanceTimersByTime(1);
		expect(fn).toHaveBeenCalledTimes(1);
		expect(fn).toHaveBeenCalledWith('b');
	});

	it('runs again for a call made after the previous one ran', () => {
		const fn = jest.fn();
		const debounced = debounce(fn, 500);

		debounced('a');
		jest.advanceTimersByTime(500);
		debounced('b');
		jest.advanceTimersByTime(500);

		expect(fn.mock.calls).toEqual([['a'], ['b']]);
	});

	it('drops the pending call on cancel and accepts new ones', () => {
		const fn = jest.fn();
		const debounced = debounce(fn, 500);

		debounced('a');
		debounced.cancel();
		jest.advanceTimersByTime(500);
		expect(fn).not.toHaveBeenCalled();

		debounced('b');
		jest.advanceTimersByTime(500);
		expect(fn).toHaveBeenCalledWith('b');
	});
});
