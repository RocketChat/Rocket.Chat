import { Box, Stack, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FormFieldSectionProps = {
	/** The section's heading, naming the field it defines */
	title: ReactNode;
	/** The actions on the field, such as moving or removing it */
	actions: ReactNode;
	children: ReactNode;
};

/**
 * One field of a form being defined: a heading with its actions, over the settings of the field, set apart from the
 * fields around it.
 */
const FormFieldSection = ({ title, actions, children }: FormFieldSectionProps) => (
	<Box is='section' borderWidth='default' borderColor='extra-light' borderRadius='medium' padding='x16'>
		<Stack gap='x16'>
			<Stack direction='row' justify='space-between' align='center'>
				<Text is='h3' fontScale='h5'>
					{title}
				</Text>
				{actions}
			</Stack>
			{children}
		</Stack>
	</Box>
);

export default FormFieldSection;
