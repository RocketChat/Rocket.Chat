import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { BubbleDate } from './BubbleDate';
import { createBubbleDateStore } from './bubbleDateStore';

it.each([
	['visible', true],
	['hidden', false],
])('does not capture the mouse while %s', (_, show) => {
	const store = createBubbleDateStore();
	store.set((current) => ({ ...current, date: '2026-11-03T12:34:56.789Z', show }));

	render(<BubbleDate store={store} />, { wrapper: mockAppRoot().build() });

	expect(screen.getByText(/2026/)).toHaveStyle({ pointerEvents: 'none' });
});
