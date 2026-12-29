import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type DeviceUserProps = {
	/** The user's avatar. */
	avatar: ReactNode;
	/** The user's status bullet. */
	status: ReactNode;
	/** The name and the username after it, as `Text`. */
	children: ReactNode;
};

const keepsMediaTruncatesNames = css`
	& > :not(:last-child) {
		flex-shrink: 0;
	}

	& > :last-child > * {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
`;

/**
 * Who a device belongs to: their avatar, status and name, in a row. A long name or username ends in an ellipsis.
 */
const DeviceUser = ({ avatar, status, children }: DeviceUserProps) => (
	<Box display='flex' alignItems='center' gap='x8' className={keepsMediaTruncatesNames}>
		{avatar}
		{status}
		<Box display='flex' gap='x8' minWidth={0}>
			{children}
		</Box>
	</Box>
);

export default DeviceUser;
