import { FieldGroup } from '@rocket.chat/fuselage';
import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';

import SecurityPolicyField from './SecurityPolicyField';
import ContentColumn from '../../../../components/ContentColumn';

const meta = {
	component: SecurityPolicyField,
	decorators: [
		mockAppRoot().withTranslations('en', 'core', en).withSetting('ABAC_Security_Labels_Max_SPIF_Size', 1024).buildStoryDecorator(),
		(Story) => (
			<ContentColumn>
				<FieldGroup>
					<Story />
				</FieldGroup>
			</ContentColumn>
		),
	],
	args: { policy: null },
} satisfies Meta<typeof SecurityPolicyField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NoPolicy: Story = {};

export const ActivePolicy: Story = {
	args: {
		policy: {
			_id: 'policy',
			_updatedAt: new Date().toISOString(),
			policyId: '1.3.26.1.3.1',
			name: 'NATO',
			version: '8',
			summary: { id: '1.3.26.1.3.1', name: 'NATO', version: '8', classifications: 5, tagSets: 3, categories: 26, markings: 40 },
			fileName: 'NATO Security Policy-v8.spif',
			sizeBytes: 980 * 1024,
			active: true,
			uploadedAt: new Date().toISOString(),
			uploadedBy: { _id: 'admin', username: 'admin' },
		},
	},
};

export const Unavailable: Story = {
	args: { disabled: true },
};
