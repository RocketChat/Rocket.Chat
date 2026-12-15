import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PasswordModeOptionsProps = {
	/** The accessible name of the group. */
	label: string;
	/** One `PasswordModeOption` per way of setting the password, with any hint between them. */
	children: ReactNode;
};

/**
 * The radio group that picks how a user's password is set.
 */
const PasswordModeOptions = ({ label, children }: PasswordModeOptionsProps) => (
	<Box role='radiogroup' aria-label={label} display='flex' flexDirection='column' gap='x8' paddingBlockStart='x4'>
		{children}
	</Box>
);

export default PasswordModeOptions;
