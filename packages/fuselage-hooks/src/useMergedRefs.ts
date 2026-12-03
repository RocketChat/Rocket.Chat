import type { Ref, RefCallback, RefObject } from 'react';
import { useRef } from 'react';

const isRefCallback = <T>(x: unknown): x is RefCallback<T> => typeof x === 'function';
const isRefObject = <T>(x: unknown): x is RefObject<T | null> => typeof x === 'object' && x !== null;

const areRefsEqual = <T>(a: readonly (Ref<T> | null | undefined)[], b: readonly (Ref<T> | null | undefined)[]) =>
	a.length === b.length && a.every((ref, index) => Object.is(ref, b[index]));

const createMergedRef =
	<T>(refs: readonly (Ref<T> | null | undefined)[]): RefCallback<T> =>
	(refValue: T | null) => {
		const cleanups: (() => void)[] = [];
		let hasCleanup = false;

		for (const ref of refs) {
			if (!ref) {
				continue;
			}

			if (isRefCallback<T>(ref)) {
				const cleanup = ref(refValue);
				if (typeof cleanup === 'function') {
					hasCleanup = true;
					cleanups.push(cleanup);
				} else {
					cleanups.push(() => {
						ref(null);
					});
				}
				continue;
			}

			if (isRefObject<T>(ref)) {
				ref.current = refValue;
				cleanups.push(() => {
					ref.current = null;
				});
			}
		}

		if (refValue !== null && hasCleanup) {
			return () => {
				for (const cleanup of cleanups) {
					cleanup();
				}
			};
		}

		return undefined;
	};

/**
 * Hook to merge refs and callbacks refs into a single callback ref. Useful when your component need a internal ref
 * while receiving a forwared ref.
 *
 * @param refs - the refs and callback refs that should be merged
 * @return a merged callback ref
 * @public
 */
export const useMergedRefs = <T>(...refs: (Ref<T> | null | undefined)[]): RefCallback<T> => {
	const stateRef = useRef<{
		refs: readonly (Ref<T> | null | undefined)[];
		mergedRef: RefCallback<T>;
	} | null>(null);

	if (stateRef.current === null || !areRefsEqual(stateRef.current.refs, refs)) {
		stateRef.current = {
			refs,
			mergedRef: createMergedRef(refs),
		};
	}

	return stateRef.current.mergedRef;
};
