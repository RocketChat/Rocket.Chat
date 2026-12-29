import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { createFakeRoom, createFakeSubscription } from '../../../../../tests/mocks/data';
import Encrypted from './Encrypted';

const room = createFakeRoom({ encrypted: true });

const renderWithRoomKey = (E2EKey: string) =>
	render(<Encrypted room={room} />, {
		wrapper: mockAppRoot()
			.withSetting('E2E_Enable', true)
			.withSubscription(createFakeSubscription({ rid: room._id, E2EKey }))
			.withTranslations('en', 'core', {
				Encrypted: 'Encrypted',
				Encrypted_post_quantum_secure: 'Encrypted, post-quantum secure',
			})
			.build(),
	});

describe('Encrypted', () => {
	it('says that the room is post-quantum secure when the room key of the user is in the post-quantum format', () => {
		renderWithRoomKey('key-id.xwing.AAAA.BBBB');

		expect(screen.getByTitle('Encrypted, post-quantum secure')).toBeInTheDocument();
	});

	it('says only that the room is encrypted when the room key of the user is an RSA room key', () => {
		renderWithRoomKey('rsa-room-key');

		expect(screen.getByTitle('Encrypted')).toBeInTheDocument();
	});
});
