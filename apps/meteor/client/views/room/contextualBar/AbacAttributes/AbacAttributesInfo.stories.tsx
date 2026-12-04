import { Box } from '@rocket.chat/fuselage';
import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { Contextualbar } from '@rocket.chat/ui-client';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import AbacAttributesInfo from './AbacAttributesInfo';

const meta = {
	component: AbacAttributesInfo,
	parameters: { layout: 'fullscreen' },
	args: {
		attributes: [
			{ key: 'Clearance', values: ['SECRET'] },
			{ key: 'Releasable to', values: ['NSO', 'FRA', 'BRA'] },
			{ key: 'Project', values: ['north-shield', 'polar-dawn'] },
		],
		assignable: [
			{ key: 'Clearance', values: ['UNCLASSIFIED', 'RESTRICTED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET'], rule: 'ordered' },
			{ key: 'Releasable to', values: ['NSO', 'FRA', 'BRA'], rule: 'anyOf' },
			{ key: 'Project', values: ['north-shield', 'polar-dawn'], rule: 'allOf' },
		],
		requiredKeys: [],
		policy: { name: 'NORTH SHIELD coalition policy' },
		isTeam: false,
		onManage: action('onManage'),
		onManageLabels: action('onManageLabels'),
		onClose: action('onClose'),
	},
	decorators: [
		mockAppRoot().withTranslations('en', 'core', en).buildStoryDecorator(),
		(fn) => (
			<Box height='100vh'>
				<Contextualbar>{fn()}</Contextualbar>
			</Box>
		),
	],
} satisfies Meta<typeof AbacAttributesInfo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const LabelsDisabled: Story = { args: { securityLabelsEnabled: false } };

export const LabelsEnabled: Story = { args: { securityLabelsEnabled: true } };

export const WithoutLabels: Story = { args: { onManageLabels: undefined } };
