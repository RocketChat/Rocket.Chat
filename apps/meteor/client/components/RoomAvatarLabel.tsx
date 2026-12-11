import { Box } from '@rocket.chat/fuselage';
import { RoomAvatar } from '@rocket.chat/ui-avatar';
import type { ComponentProps, ReactNode } from 'react';

export type RoomAvatarLabelProps = {
	room: ComponentProps<typeof RoomAvatar>['room'];
	children: ReactNode;
};

/**
 * A room shown as the value of a single autocomplete: its avatar followed by its name.
 */
const RoomAvatarLabel = ({ room, children }: RoomAvatarLabelProps) => (
	<Box display='flex' alignItems='center' gap='x4'>
		<RoomAvatar size='x20' room={room} />
		{children}
	</Box>
);

export default RoomAvatarLabel;
