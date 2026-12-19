import type { Meta } from '@storybook/react';

import ActionSettingInput from './ActionSettingInput';

export default {
	component: ActionSettingInput,
} satisfies Meta<typeof ActionSettingInput>;

export const Default = {
	args: {
		_id: 'setting_id',
		label: 'Test SMTP settings',
		actionText: 'Action text',
		value: { method: 'POST', path: '/v1/smtp.test' },
	},
};

export const Disabled = {
	args: {
		_id: 'setting_id',
		label: 'Test SMTP settings',
		actionText: 'Action text',
		value: { method: 'POST', path: '/v1/smtp.test' },
		disabled: true,
	},
};

export const WithinChangedSection = {
	args: {
		_id: 'setting_id',
		label: 'Test SMTP settings',
		actionText: 'Action text',
		value: { method: 'POST', path: '/v1/smtp.test' },
		sectionChanged: true,
	},
};
