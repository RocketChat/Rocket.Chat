import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PermissionNameProps = {
	children: ReactNode;
};

/**
 * A permission's name in the first column of the permissions table, cut with an ellipsis past 284px.
 */
const PermissionName = ({ children }: PermissionNameProps) => (
	<Box maxWidth='x284' withTruncatedText>
		{children}
	</Box>
);

export default PermissionName;
