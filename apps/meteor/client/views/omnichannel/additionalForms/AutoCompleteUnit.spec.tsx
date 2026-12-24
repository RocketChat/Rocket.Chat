import { Field, FieldError, FieldLabel, FieldRow } from '@rocket.chat/fuselage';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import AutoCompleteUnit from './AutoCompleteUnit';

const appRoot = mockAppRoot()
	.withEndpoint('GET', '/v1/livechat/units', () => ({ units: [], count: 0, offset: 0, total: 0 }))
	.build();

describe('AutoCompleteUnit', () => {
	it('should be named by the label that points to it', () => {
		render(
			<Field>
				<FieldLabel htmlFor='unit'>Business unit</FieldLabel>
				<FieldRow>
					<AutoCompleteUnit id='unit' value='' onChange={jest.fn()} />
				</FieldRow>
			</Field>,
			{ wrapper: appRoot },
		);

		expect(screen.getByRole('textbox')).toHaveAccessibleName('Business unit');
		expect(screen.queryByLabelText('Unit')).not.toBeInTheDocument();
	});

	it('should expose its error to assistive technologies', () => {
		render(
			<Field>
				<FieldLabel htmlFor='unit'>Business unit</FieldLabel>
				<FieldRow>
					<AutoCompleteUnit id='unit' value='' onChange={jest.fn()} error='Required' aria-describedby='unit-error' aria-invalid />
				</FieldRow>
				<FieldError id='unit-error'>Required</FieldError>
			</Field>,
			{ wrapper: appRoot },
		);

		expect(screen.getByRole('textbox')).toBeInvalid();
		expect(screen.getByRole('textbox')).toHaveAccessibleDescription('Required');
	});

	it('should be disabled when requested', () => {
		render(<AutoCompleteUnit id='unit' value='' onChange={jest.fn()} disabled />, { wrapper: appRoot });

		expect(screen.getByRole('textbox')).toBeDisabled();
	});
});
