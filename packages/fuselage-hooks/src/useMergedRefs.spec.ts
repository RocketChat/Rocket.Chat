import { createRef } from 'react';

import { renderHook } from './testing.js';
import { useMergedRefs } from './useMergedRefs.js';

it('returns a callback ref', () => {
	const { result } = renderHook(() => useMergedRefs());

	expect(result.current).toEqual(expect.any(Function));
});

it('works without any arguments', () => {
	const { result } = renderHook(() => jest.fn(useMergedRefs()));

	const value = Symbol();
	result.current(value);

	expect(result.current).toHaveBeenCalledWith(value);
});

it('works with one ref', () => {
	const ref = createRef();

	const { result } = renderHook(() => useMergedRefs(ref));

	const value = Symbol();
	result.current(value);

	expect(ref.current).toBe(value);
});

it('works with many refs', () => {
	const refs = Array.from({ length: 10 }).map(() => createRef());

	const { result } = renderHook(() => useMergedRefs(...refs));

	const value = Symbol();
	result.current(value);

	refs.forEach((ref) => expect(ref.current).toBe(value));
});

it('works with callback ref', () => {
	const callbackRef = jest.fn();

	const { result } = renderHook(() => useMergedRefs(callbackRef));

	const value = Symbol();
	result.current(value);

	expect(callbackRef).toHaveBeenCalledWith(value);
});

it('works with refs and callback refs', () => {
	const refs = Array.from({ length: 5 }).map(() => createRef());
	const callbackRefs = Array.from({ length: 5 }).map(() => jest.fn());

	const { result } = renderHook(() => useMergedRefs(...refs, ...callbackRefs));

	const value = Symbol();
	result.current(value);

	refs.forEach((ref) => expect(ref.current).toBe(value));
	callbackRefs.forEach((callbackRef) => expect(callbackRef).toHaveBeenCalledWith(value));
});

describe('detaching', () => {
	it('sets object refs back to null with the cleanup', () => {
		const ref = createRef<symbol>();
		const { result } = renderHook(() => useMergedRefs(ref));

		const cleanup = result.current(Symbol());
		cleanup?.();

		expect(ref.current).toBeNull();
	});

	it('calls a callback ref that returned nothing with null', () => {
		const callbackRef = jest.fn();
		const { result } = renderHook(() => useMergedRefs(callbackRef));

		const value = Symbol();
		const cleanup = result.current(value);
		cleanup?.();

		expect(callbackRef.mock.calls).toEqual([[value], [null]]);
	});

	it('runs the cleanup of a callback ref instead of calling it with null', () => {
		const refCleanup = jest.fn();
		const callbackRef = jest.fn(() => refCleanup);
		const { result } = renderHook(() => useMergedRefs(callbackRef));

		const cleanup = result.current(Symbol());
		cleanup?.();

		expect(refCleanup).toHaveBeenCalledTimes(1);
		expect(callbackRef).toHaveBeenCalledTimes(1);
	});

	it('detaches when called with null, for callers that are not React', () => {
		const refCleanup = jest.fn();
		const legacyRef = jest.fn();
		const objectRef = createRef<symbol>();
		const { result } = renderHook(() => useMergedRefs(() => refCleanup, legacyRef, objectRef));

		result.current(Symbol());
		result.current(null);

		expect(refCleanup).toHaveBeenCalledTimes(1);
		expect(legacyRef).toHaveBeenLastCalledWith(null);
		expect(objectRef.current).toBeNull();
	});

	it('detaches only once', () => {
		const refCleanup = jest.fn();
		const { result } = renderHook(() => useMergedRefs(() => refCleanup));

		const cleanup = result.current(Symbol());
		result.current(null);
		cleanup?.();

		expect(refCleanup).toHaveBeenCalledTimes(1);
	});

	it('detaches the refs it attached to after the refs change', () => {
		const first = jest.fn();
		const second = jest.fn();
		const { result, rerender } = renderHook(({ ref }) => useMergedRefs(ref), { initialProps: { ref: first } });

		const value = Symbol();
		const cleanup = result.current(value);
		rerender({ ref: second });
		cleanup?.();

		expect(first.mock.calls).toEqual([[value], [null]]);
		expect(second).not.toHaveBeenCalled();
	});

	it('attaches the latest refs on the next attach', () => {
		const first = jest.fn();
		const second = jest.fn();
		const { result, rerender } = renderHook(({ ref }) => useMergedRefs(ref), { initialProps: { ref: first } });

		rerender({ ref: second });
		const value = Symbol();
		result.current(value);

		expect(second).toHaveBeenCalledWith(value);
		expect(first).not.toHaveBeenCalled();
	});
});
