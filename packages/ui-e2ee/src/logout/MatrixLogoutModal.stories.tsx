import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { FakeMatrixClientProvider } from '../testing/createFakeMatrixClient.js';
import { awaitingApproval, backedUp, backingUp, notSetUp } from '../testing/fixtures.js';
import MatrixLogoutModal from './MatrixLogoutModal.js';

const never = () => new Promise<never>(() => undefined);

/** Logging out removes the keys of this browser, so the dialog says what would be lost. */
const meta = {
	component: MatrixLogoutModal,
	args: {
		device: JSON.stringify([backedUp.userId, backedUp.currentDeviceId]),
		reset: false,
		onCancel: action('cancel'),
		onExit: action('exit'),
	},
	render: (args, { parameters }) => (
		<FakeMatrixClientProvider operations={parameters.operations}>
			<MatrixLogoutModal device={args.device} reset={args.reset} initial={args.initial} onCancel={args.onCancel} onExit={args.onExit} />
		</FakeMatrixClientProvider>
	),
} satisfies Meta<typeof MatrixLogoutModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = { args: { initial: { status: 'ready', list: backedUp } } };

export const RecoveryNotSetUp: Story = { args: { initial: { status: 'unprotected', list: notSetUp } } };

export const Locked: Story = { args: { initial: { status: 'locked', list: awaitingApproval } } };

export const FinishingBackup: Story = {
	args: { initial: { status: 'incomplete', list: backingUp } },
	parameters: { operations: { backupMatrixKeys: never } },
};

export const BackupFailed: Story = { args: { initial: { status: 'unconfirmed', list: backedUp, notice: 'backup-error' } } };

export const KeyNotSaved: Story = { args: { initial: { status: 'unsaved', list: backedUp } } };

export const Offline: Story = { args: { initial: { status: 'offline' } } };

export const Revoked: Story = { args: { initial: { status: 'revoked' } } };

export const BeforePasswordReset: Story = { args: { reset: true, initial: { status: 'ready', list: backedUp } } };
