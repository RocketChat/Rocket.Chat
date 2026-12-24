import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import CodeSettingInput from './CodeSettingInput';

const codeMirror = jest.fn();

jest.mock('./CodeMirror', () => ({
	__esModule: true,
	default: (props: { readOnly: boolean }) => {
		codeMirror(props);
		return null;
	},
}));

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		Invalid_JSON: 'Invalid JSON',
	})
	.build();

const baseProps = {
	_id: 'Test_JSON',
	label: 'Test JSON',
	hint: '',
	code: 'application/json',
	packageValue: '{}',
	readonly: false,
	disabled: false,
	hasResetButton: false,
	onChangeValue: () => undefined,
} as const;

describe('CodeSettingInput', () => {
	it('renders the error when the value is invalid JSON', () => {
		render(<CodeSettingInput {...baseProps} value='{ invalid' />, { wrapper: appRoot });
		expect(screen.getByText('Invalid JSON')).toBeInTheDocument();
	});

	it('announces the error as an alert associated with the editor', () => {
		render(<CodeSettingInput {...baseProps} value='{ invalid' />, { wrapper: appRoot });
		const alert = screen.getByRole('alert');
		expect(alert).toHaveTextContent('Invalid JSON');
		expect(screen.getByRole('code')).toHaveAttribute('aria-describedby', alert.id);
	});

	it('does not render an error when the value is valid JSON', () => {
		render(<CodeSettingInput {...baseProps} value='{}' />, { wrapper: appRoot });
		expect(screen.queryByText('Invalid JSON')).not.toBeInTheDocument();
	});

	it.each([
		{ readonly: false, disabled: false, readOnly: false },
		{ readonly: true, disabled: false, readOnly: true },
		{ readonly: false, disabled: true, readOnly: true },
	])('makes the editor read-only=$readOnly when readonly=$readonly and disabled=$disabled', ({ readonly, disabled, readOnly }) => {
		render(<CodeSettingInput {...baseProps} readonly={readonly} disabled={disabled} value='{}' />, { wrapper: appRoot });
		expect(codeMirror).toHaveBeenLastCalledWith(expect.objectContaining({ readOnly }));
	});
});
