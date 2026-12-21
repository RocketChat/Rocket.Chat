import type { ISetting } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import EditableSettingsProvider from '../EditableSettingsProvider';
import Setting from './Setting';

const settingStructure = {
	packageValue: 'default',
	sorter: 0,
	blocked: false,
	public: true,
	type: 'string',
	i18nLabel: 'Test_Setting',
	i18nDescription: 'Test_Setting_Description',
	enableQuery: undefined,
	displayQuery: undefined,
} as Partial<ISetting>;

const renderSetting = (value: string, structure: Partial<ISetting>) =>
	render(<Setting settingId='Test_Setting' />, {
		wrapper: mockAppRoot()
			.wrap((children) => <EditableSettingsProvider>{children}</EditableSettingsProvider>)
			.withSetting('Test_Setting', value, { ...settingStructure, ...structure })
			.build(),
	});

describe('Setting', () => {
	it('should let the admin edit a setting that is not blocked', () => {
		renderSetting('changed', {});

		expect(screen.getByRole('textbox')).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
	});

	it('should show a blocked setting as read-only, without a reset button', () => {
		renderSetting('changed', { blocked: true });

		expect(screen.getByRole('textbox')).toBeDisabled();
		expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();
	});
});
