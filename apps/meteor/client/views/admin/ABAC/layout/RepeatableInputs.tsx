import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RepeatableInputsProps = {
	/** The inputs, each with its own errors under it. */
	children: ReactNode;
	/** The button that adds or removes an input, under the inputs. */
	action?: ReactNode;
};

/**
 * A field's list of inputs of the same kind, with the button that changes the list under them.
 */
const RepeatableInputs = ({ children, action }: RepeatableInputsProps) => (
	<Box display='flex' flexDirection='column' width='full' gap='x8'>
		<Box display='flex' flexDirection='column'>
			{children}
		</Box>
		{action}
	</Box>
);

export default RepeatableInputs;
