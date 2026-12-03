import { renderHook } from '@testing-library/react';

import { useNodesByKey } from './useNodesByKey.js';

// A new ref would detach and attach the item again on every render after, along with any ref merged with it.
it("keeps a key's ref once its node is attached again", () => {
	const { result } = renderHook(() => useNodesByKey<HTMLElement>());
	const [nodes, refFor] = result.current;
	const node = document.createElement('li');

	const ref = refFor('a');
	const detach = ref(node);
	if (typeof detach === 'function') {
		detach();
	}
	ref(node);

	expect(refFor('a')).toBe(ref);
	expect(nodes.get('a')).toBe(node);
});
