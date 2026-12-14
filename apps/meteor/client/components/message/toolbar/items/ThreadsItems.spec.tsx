import { mockAppRoot } from '@rocket.chat/mock-providers';
import { EmojiPickerContext } from '@rocket.chat/ui-emoji-picker';
import { render, screen } from '@testing-library/react';
import type { ContextType } from 'react';

import ThreadsItems from './ThreadsItems';
import FakeRoomProvider from '../../../../../tests/mocks/client/FakeRoomProvider';
import { createFakeMessage, createFakeRoom, createFakeSubscription } from '../../../../../tests/mocks/data';

const room = createFakeRoom({ t: 'c' });

const emojiPicker = { quickReactions: [] } as unknown as ContextType<typeof EmojiPickerContext>;

const renderItems = (message: ReturnType<typeof createFakeMessage>) =>
	render(
		<FakeRoomProvider roomOverrides={room}>
			<ThreadsItems message={message} room={room} subscription={createFakeSubscription({ rid: room._id })} />
		</FakeRoomProvider>,
		{
			wrapper: mockAppRoot()
				.withTranslations('en', 'core', { Jump_to_message: 'Jump to message' })
				.wrap((children) => <EmojiPickerContext.Provider value={emojiPicker}>{children}</EmojiPickerContext.Provider>)
				.build(),
		},
	);

describe('ThreadsItems', () => {
	it('offers "Jump to message" on the first message of a thread', () => {
		renderItems(createFakeMessage({ rid: room._id, tmid: undefined }));

		expect(screen.getByRole('button', { name: 'Jump to message' })).toBeInTheDocument();
	});

	it('does not offer "Jump to message" on a thread reply', () => {
		renderItems(createFakeMessage({ rid: room._id, tmid: 'thread-id' }));

		expect(screen.queryByRole('button', { name: 'Jump to message' })).not.toBeInTheDocument();
	});
});
