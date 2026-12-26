import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import MessageBoxReply from './MessageBoxReply';

jest.mock('../../../../lib/getURL', () => ({ getURL: (url: string) => url }));

const appRoot = mockAppRoot().withUserPreference('displayAvatars', true).build();

const user = { _id: 'bot-id', username: 'bot', name: 'Bot' };

const getAvatar = () => screen.getByRole('presentation', { hidden: true });

it('should show the custom name and avatar of the quoted message', () => {
	const reply = createFakeMessage({ u: user, alias: 'Status Update', avatar: 'https://example.com/check.png' });

	render(<MessageBoxReply reply={reply} />, { wrapper: appRoot });

	expect(screen.getByText('Status Update')).toBeInTheDocument();
	expect(getAvatar()).toHaveAttribute('src', 'https://example.com/check.png');
});

it('should show the avatar of the user when the quoted message has no custom avatar', () => {
	const reply = createFakeMessage({ u: user, alias: undefined, avatar: undefined });

	render(<MessageBoxReply reply={reply} />, { wrapper: appRoot });

	expect(getAvatar()).toHaveAttribute('src', '/avatar/bot');
});
