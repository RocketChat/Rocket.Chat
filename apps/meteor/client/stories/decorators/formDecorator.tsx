import type { Decorator } from '@storybook/react';
import type { DefaultValues, FieldValues } from 'react-hook-form';

import FormRoot from './FormRoot';

/** Provides the form that a field group or form section reads through `useFormContext`. */
export const formDecorator = <TValues extends FieldValues>(defaultValues: DefaultValues<TValues>): Decorator => {
	const FormDecorator: Decorator = (Story) => (
		<FormRoot defaultValues={defaultValues}>
			<Story />
		</FormRoot>
	);

	return FormDecorator;
};
