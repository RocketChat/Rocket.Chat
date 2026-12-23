import type { Ref, RefCallback } from 'react';
import { useCallback, useRef } from 'react';

import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect.js';

const attachRef = <T>(ref: Ref<T> | null | undefined, refValue: T): (() => void) => {
	if (typeof ref === 'function') {
		const cleanup = ref(refValue);
		return typeof cleanup === 'function' ? cleanup : () => ref(null);
	}

	if (ref && typeof ref === 'object') {
		ref.current = refValue;
		return () => {
			ref.current = null;
		};
	}

	return () => undefined;
};

/**
 * Hook to merge refs and callbacks refs into a single callback ref. Useful when your component need a internal ref
 * while receiving a forwared ref.
 *
 * @param refs - the refs and callback refs that should be merged
 * @return a merged callback ref; it returns a cleanup that detaches every ref, and does the same when called with `null`
 * @public
 */
export const useMergedRefs = <T>(...refs: (Ref<T> | null | undefined)[]): RefCallback<T> => {
	const refsRef = useRef(refs);
	const detachRef = useRef<() => void>(undefined);

	useIsomorphicLayoutEffect(() => {
		refsRef.current = refs;
	});

	return useCallback((refValue: T | null) => {
		detachRef.current?.();

		if (refValue === null) {
			return;
		}

		const cleanups = refsRef.current.map((ref) => attachRef(ref, refValue));
		const detach = () => {
			if (detachRef.current !== detach) {
				return;
			}

			detachRef.current = undefined;
			cleanups.forEach((cleanup) => cleanup());
		};
		detachRef.current = detach;

		return detach;
	}, []);
};
