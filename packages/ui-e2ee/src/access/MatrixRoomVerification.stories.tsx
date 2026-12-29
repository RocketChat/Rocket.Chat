import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { FakeMatrixClientProvider } from '../testing/createFakeMatrixClient.js';
import { activeVerification, awaitingApproval, emoji, idleVerification } from '../testing/fixtures.js';
import MatrixRoomVerification from './MatrixRoomVerification.js';

/** Getting this browser approved from another device, without leaving the room. */
const meta = {
	component: MatrixRoomVerification,
	args: {
		list: awaitingApproval,
		approved: false,
		onClose: action('close'),
		onRefresh: action('refresh'),
		onHelp: action('help'),
		onRecover: action('recover'),
	},
	parameters: { verification: idleVerification },
	decorators: [
		(Story, { parameters }) => (
			<FakeMatrixClientProvider verification={parameters.verification}>
				<Story />
			</FakeMatrixClientProvider>
		),
	],
} satisfies Meta<typeof MatrixRoomVerification>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ChooseDevice: Story = {};

export const RequestSent: Story = { parameters: { verification: { ...activeVerification, phase: 'requested' } } };

export const CompareEmoji: Story = { parameters: { verification: { ...activeVerification, ...emoji, phase: 'sas' } } };
