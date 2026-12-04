import type { AbacSecurityPolicyCheck } from '@rocket.chat/core-typings';
import en from '@rocket.chat/i18n/dist/resources/en.i18n.json';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import SecurityPolicyDetailsModal from './SecurityPolicyDetailsModal';
import SecurityPolicyUploadModal from './SecurityPolicyUploadModal';

const policy: Extract<AbacSecurityPolicyCheck, { ok: true }> = {
	ok: true,
	summary: { id: '1.3.26.1.3.1', name: 'NATO', version: '8', classifications: 5, tagSets: 3, categories: 26, markings: 40 },
	description: {
		classifications: [
			{ lacv: 1, name: 'UNCLASSIFIED', marking: 'NS UNCLASSIFIED', shortMarking: 'NS-U', color: 'green' },
			{ lacv: 2, name: 'RESTRICTED', marking: 'NS RESTRICTED', shortMarking: 'NS-R', color: 'blue' },
			{ lacv: 3, name: 'CONFIDENTIAL', marking: 'NS CONFIDENTIAL', shortMarking: 'NS-C', color: 'orange' },
			{ lacv: 4, name: 'SECRET', marking: 'NS SECRET', shortMarking: 'NS-S', color: 'red' },
			{ lacv: 5, name: 'TOP SECRET', marking: 'NS TOP SECRET', shortMarking: 'NS-TS', color: 'red' },
		],
		categories: [
			{ name: 'Special Category', tagType: 'restrictive', values: 3 },
			{ name: 'Releasable To', tagType: 'permissive', values: 16 },
			{ name: 'Operation', tagType: 'permissive', values: 2 },
			{ name: 'Administrative', tagType: 'informative', values: 4 },
			{ name: 'Handling', tagType: 'informative', values: 1 },
		],
		markingLanguages: ['en', 'fr'],
		markingForms: ['full', 'short'],
	},
	warnings: [],
};

const file = new File(['<SPIF/>'], 'NATO Security Policy-v8.spif', { type: 'application/xml' });

const appRoot = ({ check = policy, attributesTotal = 0 }: { check?: AbacSecurityPolicyCheck; attributesTotal?: number } = {}) =>
	mockAppRoot()
		.withTranslations('en', 'core', en)
		.withSetting('ABAC_Security_Labels_Max_SPIF_Size', 1024)
		.withEndpoint('POST', '/v1/abac/security-policy.check', async () => check)
		.withEndpoint('POST', '/v1/abac/security-policy', async () => ({ summary: policy.summary, removedValues: [] }))
		.withEndpoint('GET', '/v1/abac/attributes', async () => ({ attributes: [], offset: 0, count: 0, total: attributesTotal }))
		.buildStoryDecorator();

const meta = {
	component: SecurityPolicyUploadModal,
	args: { file, replacing: false, onClose: action('onClose') },
	parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SecurityPolicyUploadModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Review: Story = {
	decorators: [appRoot()],
};

export const ReplacesLocalAttributes: Story = {
	decorators: [appRoot({ attributesTotal: 4 })],
};

export const NotASpif: Story = {
	decorators: [appRoot({ check: { ok: false, error: { code: 'not-xml', message: 'Unexpected close tag.', line: 42 } } })],
};

export const Details: Story = {
	decorators: [appRoot()],
	render: ({ onClose }) => (
		<SecurityPolicyDetailsModal
			policy={{
				_id: 'policy',
				_updatedAt: new Date().toISOString(),
				policyId: policy.summary.id,
				name: policy.summary.name,
				version: policy.summary.version,
				summary: policy.summary,
				description: policy.description,
				fileName: file.name,
				sizeBytes: 980 * 1024,
				active: true,
				uploadedAt: new Date().toISOString(),
				uploadedBy: { _id: 'admin', username: 'admin' },
			}}
			onClose={onClose}
		/>
	),
};
