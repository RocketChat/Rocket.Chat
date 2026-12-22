import { MockedServerContext } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { UiKitAttachment, UiKitMessage } from '.';
import { UiKitContext } from '../contexts/UiKitContext';

const actions = {
	type: 'actions',
	blockId: 'block',
	elements: Array.from({ length: 6 }, (_, index) => ({
		type: 'button',
		actionId: String(index),
		text: { type: 'plain_text', text: `Button ${index}` },
	})),
};

const renderSurface = (surface: typeof UiKitAttachment | typeof UiKitMessage) =>
	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action: jest.fn(), updateState: jest.fn(), values: {}, appId: 'app' }}>
				{surface([actions] as never)}
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

describe('UiKitAttachment', () => {
	it('should show every button, where a message hides the ones after the fifth', () => {
		renderSurface(UiKitAttachment);
		expect(screen.getAllByRole('button')).toHaveLength(6);

		renderSurface(UiKitMessage);
		expect(screen.getByRole('button', { name: 'Show more...' })).toBeInTheDocument();
	});

	it('should not cap the width of the block to the one of a message', () => {
		// oxlint-disable-next-line testing-library/no-node-access -- the cap is a plain Box with no role, label or text of its own
		expect(renderSurface(UiKitAttachment).container.querySelectorAll('.rcx-uikit-message-block')).toHaveLength(0);
	});
});
