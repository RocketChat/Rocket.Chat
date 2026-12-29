import { MatrixDeviceRevokedError } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { MatrixLocalKeysError } from '@rocket.chat/e2ee-matrix/MatrixLocalKeys';
import type { Meta, StoryObj } from '@storybook/react';

import { FakeMatrixClientProvider } from '../testing/createFakeMatrixClient.js';
import { awaitingApproval, backedUp, backingUp, notSetUp, thisBrowser, otherBrowser, userId } from '../testing/fixtures.js';
import MatrixDevices from './MatrixDevices.js';

const failing = (error: Error) => ({ listMatrixDevices: () => Promise.reject(error) });

/** The device inventory of the account page, in each state the engine can report. */
const meta = {
	component: MatrixDevices,
	render: (_, { parameters }) => (
		<FakeMatrixClientProvider list={parameters.list} operations={parameters.operations}>
			<MatrixDevices />
		</FakeMatrixClientProvider>
	),
} satisfies Meta<typeof MatrixDevices>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RecoveryNotSetUp: Story = { parameters: { list: notSetUp } };

export const BackedUp: Story = { parameters: { list: backedUp } };

export const BackingUp: Story = { parameters: { list: backingUp } };

export const AwaitingApproval: Story = { parameters: { list: awaitingApproval } };

export const DeviceToApprove: Story = {
	parameters: { list: { ...backedUp, devices: [thisBrowser, { ...otherBrowser, status: 'pending' }] } },
};

export const OwnIdentityChanged: Story = { parameters: { list: { ...backedUp, identityChanges: [userId] } } };

export const PeerIdentityChanged: Story = { parameters: { list: { ...backedUp, identityChanges: ['@bob:example.org'] } } };

export const BackupReplacedElsewhere: Story = { parameters: { list: { ...backedUp, backupStale: true } } };

export const ReplacementKeyUnfinished: Story = {
	parameters: { list: { ...backedUp, backupState: { total: 42, backedUp: 42, pending: false, rotation: 'ready', rotationVersion: '2' } } },
};

export const Unavailable: Story = { parameters: { operations: failing(new Error('unreachable')) } };

export const Revoked: Story = { parameters: { operations: failing(new MatrixDeviceRevokedError()) } };

export const IdentityReset: Story = { parameters: { operations: failing(new MatrixDeviceRevokedError(true)) } };

export const LocalKeysMissing: Story = { parameters: { operations: failing(new MatrixLocalKeysError()) } };
