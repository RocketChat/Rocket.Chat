import type { Meta, StoryObj } from '@storybook/react';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import Encrypted from './Encrypted';

const meta = { component: Encrypted } satisfies Meta<typeof Encrypted>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Matrix: Story = {
	args: {
		room: createFakeRoom({
			t: 'p',
			federated: true,
			federation: { mrid: '!room:example.org', version: 1, origin: 'example.org', encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
		}),
	},
};
export const Native: Story = { args: { room: createFakeRoom({ t: 'p', encrypted: true }) } };
export const Unencrypted: Story = { args: { room: createFakeRoom({ t: 'c', encrypted: false }) } };
export const Unknown: Story = { args: { room: createFakeRoom({ t: 'd', federated: true, encrypted: true }) } };
