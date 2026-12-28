import { Box, Icon } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type SearchSourceRoomProps = {
	icon: ComponentProps<typeof Icon>['name'];
	children: ReactNode;
};

/**
 * The room a found message was sent in, after the room type's icon.
 */
const SearchSourceRoom = ({ icon, children }: SearchSourceRoomProps) => (
	<Box display='flex' alignItems='center' gap='x4'>
		<Icon name={icon} size='x12' />
		{children}
	</Box>
);

export default SearchSourceRoom;
