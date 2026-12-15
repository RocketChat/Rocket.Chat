import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContextType } from 'react';

import QuoteMessageAction from './QuoteMessageAction';
import ReplyInThreadMessageAction from './ReplyInThreadMessageAction';
import { createFakeMessage, createFakeRoom, createFakeSubscription } from '../../../../../../tests/mocks/data';
import { ChatContext } from '../../../../../views/room/contexts/ChatContext';
import { RoomContext } from '../../../../../views/room/contexts/RoomContext';

const quoteMessage = jest.fn();
const chat = { composer: { quoteMessage } } as unknown as ContextType<typeof ChatContext>;

const plainRoom = () => createFakeRoom({ t: 'c' });
const xmppRoom = () =>
	createFakeRoom({ t: 'c', xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'team@conference.rc.tld' } });

const wrapperFor = (room: ReturnType<typeof createFakeRoom>) =>
	mockAppRoot()
		.withSetting('Threads_enabled', true)
		.wrap((children) => (
			<RoomContext.Provider value={{ rid: room._id, room } as unknown as ContextType<typeof RoomContext>}>
				<ChatContext.Provider value={chat}>{children}</ChatContext.Provider>
			</RoomContext.Provider>
		))
		.build();

const renderQuote = (room: ReturnType<typeof createFakeRoom>) =>
	render(<QuoteMessageAction message={createFakeMessage()} subscription={createFakeSubscription()} />, { wrapper: wrapperFor(room) });

const renderThread = (room: ReturnType<typeof createFakeRoom>) =>
	render(<ReplyInThreadMessageAction message={createFakeMessage()} room={room} subscription={createFakeSubscription()} />, {
		wrapper: wrapperFor(room),
	});

describe('message actions over XMPP (xmpp-server fmn-spiral-6 message-actions)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('R2: greys out Quote and says why in a room federated over XMPP', async () => {
		renderQuote(xmppRoom());

		const button = screen.getByRole('button', { name: 'XMPP_Quotes_Not_Shared' });
		expect(button).toBeDisabled();

		await userEvent.click(button);
		expect(quoteMessage).not.toHaveBeenCalled();
	});

	it('R3: greys out Reply in thread and says why in a room federated over XMPP', () => {
		renderThread(xmppRoom());

		expect(screen.getByRole('button', { name: 'XMPP_Threads_Not_Shared' })).toBeDisabled();
	});

	it('R4: offers both in a room of this server', async () => {
		renderQuote(plainRoom());
		renderThread(plainRoom());

		const quote = screen.getByRole('button', { name: 'Quote' });
		expect(quote).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Reply_in_thread' })).toBeEnabled();

		await userEvent.click(quote);
		expect(quoteMessage).toHaveBeenCalled();
	});
});
