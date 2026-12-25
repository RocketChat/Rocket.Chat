import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { render, screen } from '@testing-library/react';

import MultiSelectSettingInput from './MultiSelectSettingInput';

const options = [
	{ key: '1', i18nLabel: 'First option' as TranslationKey },
	{ key: '2', i18nLabel: 'Second option' as TranslationKey },
];

it.each([
	['a plain select', false],
	['a select with a filter', true],
])('lets the label name %s', (_name, autocomplete) => {
	render(
		<MultiSelectSettingInput
			_id='Setting_Id'
			label='Label'
			packageValue={['1', '2']}
			value={['1', '2']}
			values={options}
			disabled={false}
			hasResetButton={false}
			autocomplete={autocomplete}
			onChangeValue={jest.fn()}
		/>,
		{ wrapper: mockAppRoot().build() },
	);

	const select = screen.getByRole('combobox');

	expect(screen.getByLabelText('Label')).toBe(select);
	// an aria-label would replace the text of the label
	expect(select).not.toHaveAttribute('aria-label');
});
