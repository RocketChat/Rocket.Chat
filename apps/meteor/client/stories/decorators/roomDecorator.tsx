import type { Decorator } from '@storybook/react';

import type { FakeRoomProviderProps } from '../../../tests/mocks/client/FakeRoomProvider';
import FakeRoomProvider from '../../../tests/mocks/client/FakeRoomProvider';

/** Renders the story inside a room the current user is subscribed to, as screens under `views/room` expect. */
export const roomDecorator = ({ roomOverrides, subscriptionOverrides }: Omit<FakeRoomProviderProps, 'children'> = {}): Decorator => {
	const RoomDecorator: Decorator = (Story) => (
		<FakeRoomProvider roomOverrides={roomOverrides} subscriptionOverrides={subscriptionOverrides}>
			<Story />
		</FakeRoomProvider>
	);

	return RoomDecorator;
};
