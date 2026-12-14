import { Box, Chip } from '@rocket.chat/fuselage';
import { RoomAvatar } from '@rocket.chat/ui-avatar';
import type { ComponentProps, ReactNode } from 'react';

export type RoomAvatarChipProps = ComponentProps<typeof Chip> & {
	room: ComponentProps<typeof RoomAvatar>['room'];
	children: ReactNode;
};

/**
 * A selected room in a multiple autocomplete: its avatar and its name, removable.
 */
const RoomAvatarChip = ({ room, children, ...props }: RoomAvatarChipProps) => (
	<Chip {...props}>
		<Box is='span' display='flex' alignItems='center' gap='x4' margin='none'>
			<RoomAvatar size='x20' room={room} />
			{children}
		</Box>
	</Chip>
);

export default RoomAvatarChip;
