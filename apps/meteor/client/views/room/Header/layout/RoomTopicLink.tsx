import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RoomTopicLinkProps = {
	href: string;
	children: ReactNode;
};

/**
 * Stands in for a room's topic in the header, linking to where it can be set.
 */
const RoomTopicLink = ({ href, children }: RoomTopicLinkProps) => (
	<Box is='a' href={href}>
		{children}
	</Box>
);

export default RoomTopicLink;
