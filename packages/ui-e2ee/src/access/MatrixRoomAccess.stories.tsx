import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { FakeMatrixClientProvider } from '../testing/createFakeMatrixClient.js';
import { awaitingApproval, otherBrowser, thisBrowser } from '../testing/fixtures.js';
import MatrixRoomAccess from './MatrixRoomAccess.js';

/** Shown in place of an encrypted room until this browser may read it. */
const meta = {
	component: MatrixRoomAccess,
	args: { list: awaitingApproval, active: false, refresh: action('refresh') },
	decorators: [
		(Story) => (
			<FakeMatrixClientProvider>
				<Story />
			</FakeMatrixClientProvider>
		),
	],
} satisfies Meta<typeof MatrixRoomAccess>;

export default meta;

type Story = StoryObj<typeof meta>;

export const DeviceOrKey: Story = {};

export const DeviceOnly: Story = { args: { list: { ...awaitingApproval, recoveryEnabled: false } } };

export const KeyOnly: Story = { args: { list: { ...awaitingApproval, devices: [{ ...thisBrowser, status: 'pending' }] } } };

export const NeitherDeviceNorKey: Story = {
	args: {
		list: {
			...awaitingApproval,
			recoveryEnabled: false,
			devices: [
				{ ...thisBrowser, status: 'pending' },
				{ ...otherBrowser, status: 'pending' },
			],
		},
	},
};
