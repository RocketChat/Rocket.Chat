import type { Meta } from '@storybook/react';

import EndpointActionInput from './EndpointActionInput';

export default {
	component: EndpointActionInput,
} satisfies Meta<typeof EndpointActionInput>;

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
