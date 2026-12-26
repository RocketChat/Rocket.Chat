import { mockAppRoot } from '@rocket.chat/mock-providers';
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
