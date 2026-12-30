import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { FakeMatrixClientProvider } from '../testing/createFakeMatrixClient.js';
import { awaitingApproval, backedUp } from '../testing/fixtures.js';
import MatrixRecoveryReview from './MatrixRecoveryReview.js';

const done = async () => undefined;

/** The steps that change or use the recovery key, each one reviewed before it runs. */
const meta: Meta<typeof MatrixRecoveryReview> = {
	component: MatrixRecoveryReview,
	args: {
		step: 'restore',
		onStep: action('step'),
		state: { list: backedUp },
		actions: { rotate: done, reset: done, request: done, restore: done, recover: done },
	},
	decorators: [
		(Story) => (
			<FakeMatrixClientProvider>
				<Story />
			</FakeMatrixClientProvider>
		),
	],
};

export default meta;

type Story = StoryObj<typeof MatrixRecoveryReview>;

export const EnterKey: Story = { args: { canRecover: true, canRequest: true, state: { list: awaitingApproval } } };

export const KeyRejected: Story = {
	args: { step: 'recovering', canRecover: true, state: { list: awaitingApproval, notice: 'key-rejected' } },
};

export const RestoreMessages: Story = { args: { canManageBackup: true } };

export const ReplaceKey: Story = { args: { step: 'rotate', canManageBackup: true } };

export const ResetIdentity: Story = { args: { step: 'reset', canReset: true } };
