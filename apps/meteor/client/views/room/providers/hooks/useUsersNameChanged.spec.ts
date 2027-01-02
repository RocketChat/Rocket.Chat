import { renderHook } from '@testing-library/react';

import { Presence } from '../../../../lib/presence';
import { useUsersNameChanged } from './useUsersNameChanged';

const mockMessagesUpdate = jest.fn();
const mockSubscriptionsUpdate = jest.fn();
const mockNotify = jest.fn();

let handler: ((payload: { _id: string; name?: string; username?: string }) => void) | undefined;

jest.mock('@rocket.chat/ui-contexts', () => ({
	useStream: () => mockNotify,
}));

jest.mock('../../../../lib/presence', () => ({
	Presence: {
		store: new Map(),
		notify: jest.fn(),
	},
}));

jest.mock('../../../../stores', () => ({
	Messages: {
		useStore: (selector: (state: { update: typeof mockMessagesUpdate }) => unknown) => selector({ update: mockMessagesUpdate }),
	},
	Subscriptions: {
		state: {
			update: (...args: unknown[]) => mockSubscriptionsUpdate(...args),
		},
	},
}));

describe('useUsersNameChanged', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		Presence.store.clear();
		handler = undefined;
		mockNotify.mockImplementation((_event, cb) => {
			handler = cb;
			return jest.fn();
		});
	});

	it('updates cached presence name and username when the user is already in Presence.store', () => {
		Presence.store.set('u1', { _id: 'u1', username: 'admin', name: 'Admin' });
		renderHook(() => useUsersNameChanged());

		handler?.({ _id: 'u1', name: 'AdminNew', username: 'admin' });

		expect(Presence.notify).toHaveBeenCalledWith({ _id: 'u1', name: 'AdminNew', username: 'admin' });
	});

	it('omits undefined name or username when updating Presence.store', () => {
		Presence.store.set('u1', { _id: 'u1', username: 'admin', name: 'Admin' });
		renderHook(() => useUsersNameChanged());

		handler?.({ _id: 'u1', name: 'AdminNew' });

		expect(Presence.notify).toHaveBeenCalledWith({ _id: 'u1', name: 'AdminNew' });
	});

	it('does not insert a new entry into Presence.store when the user is not cached', () => {
		renderHook(() => useUsersNameChanged());

		handler?.({ _id: 'u2', name: 'New User', username: 'newuser' });

		expect(Presence.notify).not.toHaveBeenCalled();
	});
});
