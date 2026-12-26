import { mockAppRoot } from '@rocket.chat/mock-providers';
import { AvatarUrlContext } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import ForwardMessageModal from './ForwardMessageModal';

jest.mock('../../../../lib/getURL', () => ({ getURL: (url: string) => url }));

const appRoot = mockAppRoot().withUserPreference('displayAvatars', true).withSubscriptions([]).build();

it('should preview the custom name and avatar of the message', () => {
	const message = createFakeMessage({
		u: { _id: 'bot-id', username: 'bot', name: 'Bot' },
		alias: 'Status Update',
		avatar: 'https://example.com/check.png',
	});

	render(<ForwardMessageModal message={message} permalink='https://example.com/message' onClose={jest.fn()} />, { wrapper: appRoot });

	expect(screen.getByText('Status Update')).toBeInTheDocument();
	expect(screen.getByRole('presentation', { hidden: true })).toHaveAttribute('src', 'https://example.com/check.png');
});

it('should preview the user name and avatar when the message has no custom alias or avatar', () => {
	const message = createFakeMessage({
		u: { _id: 'bot-id', username: 'bot', name: 'Bot' },
		alias: undefined,
		avatar: undefined,
	});

	render(
		<AvatarUrlContext.Provider
			value={{
				getUserPathAvatar: (arg) => `/avatar/${typeof arg === 'string' ? arg : 'unexpected'}`,
				getRoomPathAvatar: () => '',
				getContactPathAvatar: () => '',
			}}
		>
			<ForwardMessageModal message={message} permalink='https://example.com/message' onClose={jest.fn()} />
		</AvatarUrlContext.Provider>,
		{ wrapper: appRoot },
	);

	expect(screen.getByText('bot')).toBeInTheDocument();
	expect(screen.getByRole('presentation', { hidden: true })).toHaveAttribute('src', '/avatar/bot');
});
