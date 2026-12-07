import { InputBox } from '@rocket.chat/fuselage';
import { useFieldReferencedByInput } from '@rocket.chat/fuselage-forms';
import type { ComponentProps } from 'react';

/**
 * A date and time input, in the user's time zone, that takes its label from the field around it.
 */
const DateTimeInput = (props: Omit<ComponentProps<typeof InputBox>, 'type'>) => {
	const labelProps = useFieldReferencedByInput();
	return <InputBox type='datetime-local' {...props} {...labelProps} />;
};

export default DateTimeInput;
