import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import SecurityLabelDetailsModal from './SecurityLabelDetailsModal';

const meta = {
	component: SecurityLabelDetailsModal,
	parameters: { layout: 'fullscreen' },
	args: {
		details: {
			policyName: 'NORTH SHIELD coalition policy',
			policyVersion: '3',
			classification: { name: 'TOP SECRET', marking: 'NS TOP SECRET', color: '#E26D0E' },
			tags: [
				{ name: 'Special category', tagType: 'restrictive', categories: ['INTEL'] },
				{ name: 'Releasable to', tagType: 'permissive', categories: ['FRA', 'USA', 'GER'] },
			],
		},
		appliedBy: 'Elena Fischer',
		appliedAt: '09:52',
		onClose: action('onClose'),
	},
	decorators: [mockAppRoot().withTranslations('en', 'core', en).buildStoryDecorator()],
} satisfies Meta<typeof SecurityLabelDetailsModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ClassificationOnly: Story = {
	args: {
		details: {
			policyName: 'NORTH SHIELD coalition policy',
			classification: { name: 'CONFIDENTIAL', marking: 'NS CONFIDENTIAL', color: '#1565C0' },
			tags: [],
		},
	},
};
