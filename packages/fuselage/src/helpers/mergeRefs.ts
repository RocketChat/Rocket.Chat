import type { Ref, RefCallback } from 'react';

type Cleanup = () => void;

type CacheNode = { next: WeakMap<object, CacheNode>; merged?: RefCallback<never> };

const cache: CacheNode = { next: new WeakMap() };
const absent = {};

const assign = <T>(ref: Ref<T> | undefined, value: T | null): Cleanup | void => {
	if (typeof ref === 'function') {
		return ref(value) as Cleanup | void;
	}

	if (ref) {
		ref.current = value;
	}
};

/**
 * One ref for an element several refs want: each gets the element, and a callback ref's cleanup runs when the element
 * goes, so a ref that binds to the element lets go of it. The same refs give back the same function, which React keeps
 * attached across renders.
 */
export const mergeRefs = <T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> => {
	let node = cache;
	for (const ref of refs) {
		const key = (ref ?? absent) as object;
		let next = node.next.get(key);
		if (!next) {
			next = { next: new WeakMap() };
			node.next.set(key, next);
		}
		node = next;
	}

	node.merged ??= ((element: T) => {
		const cleanups = refs.map((ref) => assign(ref, element));

		return () => {
			refs.forEach((ref, index) => {
				const cleanup = cleanups[index];
				if (cleanup) {
					cleanup();
				} else {
					assign(ref, null);
				}
			});
		};
	}) as RefCallback<never>;

	return node.merged as RefCallback<T>;
};
