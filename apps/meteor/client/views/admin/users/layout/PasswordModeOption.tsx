import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PasswordModeOptionProps = {
	/** The radio button. */
	control: ReactNode;
	/** Its `FieldLabel`. */
	label: ReactNode;
};

/**
 * One way of setting a user's password: a radio button followed by its label.
 */
const PasswordModeOption = ({ control, label }: PasswordModeOptionProps) => (
	<Box display='flex' alignItems='center' gap='x8'>
		{control}
		{label}
	</Box>
);

export default PasswordModeOption;
