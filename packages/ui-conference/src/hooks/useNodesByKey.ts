import type { RefCallback } from 'react';
import { useState } from 'react';

/**
 * The mounted nodes of a list's items, by key, and the ref that records each one. A key's ref keeps its identity while
 * its item is mounted, so an item that merges it with refs of its own is not detached and attached again on every render.
 */
export const useNodesByKey = <T>(): [nodes: ReadonlyMap<string, T>, refFor: (key: string) => RefCallback<T>] => {
	const [nodes] = useState(() => new Map<string, T>());
	const [refs] = useState(() => new Map<string, RefCallback<T>>());

	const refFor = (key: string) => {
		const known = refs.get(key);
		if (known) {
			return known;
		}

		const ref: RefCallback<T> = (node: T) => {
			nodes.set(key, node);
			refs.set(key, ref);
			return () => {
				nodes.delete(key);
				refs.delete(key);
			};
		};
		refs.set(key, ref);
		return ref;
	};

	return [nodes, refFor];
};
