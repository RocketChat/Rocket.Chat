import { render } from '@testing-library/react';
import { createElement, createRef, type Ref } from 'react';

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

it('keeps the same callback identity when refs do not change', () => {
	const refA = createRef<HTMLDivElement>();
	const refB = createRef<HTMLDivElement>();

	const { result, rerender } = renderHook(({ a, b }) => useMergedRefs(a, b), {
		initialProps: { a: refA, b: refB },
	});

	const initial = result.current;
	rerender({ a: refA, b: refB });

	expect(result.current).toBe(initial);
});

it('detaches the old ref and attaches the new ref when a ref prop changes', () => {
	const refA = createRef<HTMLDivElement>();
	const refB = createRef<HTMLDivElement>();
	const innerRef = createRef<HTMLDivElement>();

	const Target = ({ outerRef }: { outerRef?: Ref<HTMLDivElement> }) => {
		const mergedRef = useMergedRefs(outerRef, innerRef);
		return createElement('div', { 'data-testid': 'target', 'ref': mergedRef });
	};

	const { getByTestId, rerender } = render(createElement(Target, { outerRef: refA }));
	const node = getByTestId('target');

	expect(refA.current).toBe(node);
	expect(refB.current).toBeNull();
	expect(innerRef.current).toBe(node);

	rerender(createElement(Target, { outerRef: refB }));

	expect(refA.current).toBeNull();
	expect(refB.current).toBe(node);
	expect(innerRef.current).toBe(node);
});

it('handles a changing number of refs across renders', () => {
	const refA = createRef<HTMLDivElement>();
	const refB = createRef<HTMLDivElement>();

	const { result, rerender } = renderHook(({ refs }) => useMergedRefs(...refs), {
		initialProps: { refs: [refA] as Ref<HTMLDivElement>[] },
	});

	const first = result.current;
	rerender({ refs: [refA, refB] });

	expect(result.current).not.toBe(first);

	const el = document.createElement('div');
	result.current(el);
	expect(refA.current).toBe(el);
	expect(refB.current).toBe(el);
});

it('runs returned ref cleanups on unmount while detaching non-cleanup refs', () => {
	const cleanup = jest.fn();
	const cleanupRef = jest.fn(() => cleanup);
	const legacyCallbackRef = jest.fn();
	const objectRef = createRef<HTMLDivElement>();

	const Target = () => {
		const mergedRef = useMergedRefs<HTMLDivElement>(cleanupRef, legacyCallbackRef, objectRef);
		return createElement('div', { 'data-testid': 'target', 'ref': mergedRef });
	};

	const { getByTestId, unmount } = render(createElement(Target));
	const node = getByTestId('target');

	expect(cleanupRef).toHaveBeenLastCalledWith(node);
	expect(cleanupRef).not.toHaveBeenCalledWith(null);
	expect(legacyCallbackRef).toHaveBeenLastCalledWith(node);
	expect(objectRef.current).toBe(node);

	const cleanupsBeforeUnmount = cleanup.mock.calls.length;
	unmount();

	expect(cleanup).toHaveBeenCalledTimes(cleanupsBeforeUnmount + 1);
	expect(cleanupRef).not.toHaveBeenCalledWith(null);
	expect(legacyCallbackRef).toHaveBeenLastCalledWith(null);
	expect(objectRef.current).toBeNull();
});

it('runs the previous ref cleanup when swapping to a different ref', () => {
	const cleanupA = jest.fn();
	const refA = jest.fn(() => cleanupA);
	const refB = createRef<HTMLDivElement>();

	const Target = ({ outerRef }: { outerRef?: Ref<HTMLDivElement> }) => {
		const mergedRef = useMergedRefs<HTMLDivElement>(outerRef);
		return createElement('div', { 'data-testid': 'target', 'ref': mergedRef });
	};

	const { getByTestId, rerender } = render(createElement(Target, { outerRef: refA }));
	const node = getByTestId('target');

	expect(refA).toHaveBeenLastCalledWith(node);
	const cleanupsBeforeSwap = cleanupA.mock.calls.length;

	rerender(createElement(Target, { outerRef: refB }));

	expect(cleanupA).toHaveBeenCalledTimes(cleanupsBeforeSwap + 1);
	expect(refA).not.toHaveBeenCalledWith(null);
	expect(refB.current).toBe(node);
});

it('returns undefined when no callback ref returns a cleanup', () => {
	const objectRef = createRef<symbol>();
	const callbackRef = jest.fn();

	const { result } = renderHook(() => useMergedRefs(objectRef, callbackRef));

	const ret = result.current(Symbol());
	expect(ret).toBeUndefined();
});

it('runs retained cleanups when a caller detaches via null instead of invoking the returned cleanup', () => {
	const cleanup = jest.fn();
	const cleanupRef = jest.fn(() => cleanup);
	const legacyRef = jest.fn();
	const objectRef = createRef<symbol>();

	const { result } = renderHook(() => useMergedRefs<symbol>(cleanupRef, legacyRef, objectRef));
	const value = Symbol();

	result.current(value);
	result.current(null);

	expect(cleanup).toHaveBeenCalledTimes(1);
	expect(cleanupRef).toHaveBeenCalledTimes(1);
	expect(cleanupRef).not.toHaveBeenCalledWith(null);
	expect(legacyRef).toHaveBeenLastCalledWith(null);
	expect(objectRef.current).toBeNull();
});

it('runs remaining cleanups even if an earlier cleanup throws', () => {
	const err = new Error('cleanup failed');
	const failingCleanup = jest.fn(() => {
		throw err;
	});
	const secondCleanup = jest.fn();
	const objectRef = createRef<symbol>();

	const { result } = renderHook(() =>
		useMergedRefs<symbol>(
			() => failingCleanup,
			() => secondCleanup,
			objectRef,
		),
	);

	const detach = result.current(Symbol());
	expect(typeof detach).toBe('function');

	expect(() => detach?.()).toThrow(err);
	expect(failingCleanup).toHaveBeenCalledTimes(1);
	expect(secondCleanup).toHaveBeenCalledTimes(1);
	expect(objectRef.current).toBeNull();
});
