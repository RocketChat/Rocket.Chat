import { renderHook } from '@testing-library/react';

import { useSwipeToDismiss } from './useSwipeToDismiss.js';

const renderSwipe = () => {
	const onDismiss = jest.fn();
	const { result } = renderHook(() => useSwipeToDismiss(onDismiss));
	const node = document.createElement('li');
	Object.defineProperty(node, 'offsetWidth', { value: 300 });
	const detach = result.current(node);

	/** jsdom has no `PointerEvent`: a mouse event that carries a finger's fields stands in for it. */
	const finger = (type: 'pointerdown' | 'pointermove' | 'pointerup', pointerId: number, clientX: number) =>
		node.dispatchEvent(Object.assign(new MouseEvent(type, { clientX }), { pointerId, pointerType: 'touch' }));

	return { node, finger, detach, onDismiss };
};

it('dismisses once a finger drags it far enough sideways', () => {
	const { finger, onDismiss } = renderSwipe();

	finger('pointerdown', 1, 0);
	finger('pointermove', 1, 200);
	finger('pointerup', 1, 200);

	expect(onDismiss).toHaveBeenCalled();
});

it('springs back from a short drag', () => {
	const { node, finger, onDismiss } = renderSwipe();

	finger('pointerdown', 1, 0);
	finger('pointermove', 1, 50);
	finger('pointerup', 1, 50);

	expect(onDismiss).not.toHaveBeenCalled();
	expect(node.style.transform).toBe('');
});

// A second finger landing mid-swipe would otherwise become where the swipe started.
it('follows only the finger that started the swipe', () => {
	const { finger, onDismiss } = renderSwipe();

	finger('pointerdown', 1, 0);
	finger('pointerdown', 2, 200);
	finger('pointerup', 1, 0);

	expect(onDismiss).not.toHaveBeenCalled();
});

// The window changing layout mid-swipe lets go of the preview, and nothing would put it back.
it('puts the element back when it stops listening mid-swipe', () => {
	const { node, finger, detach } = renderSwipe();

	finger('pointerdown', 1, 0);
	finger('pointermove', 1, 50);
	if (typeof detach === 'function') {
		detach();
	}

	expect(node.style.transform).toBe('');
	expect(node.style.opacity).toBe('');
});
