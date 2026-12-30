import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import MatrixRecoveryKey from './MatrixRecoveryKey.js';

/** The only time the recovery key is shown. */
const meta = {
	component: MatrixRecoveryKey,
	args: { recoveryKey: 'EsTc ExAm pLeK ey00 1234 5678 9aBc DeFg HiJk LmNo PqRs', onDismiss: action('dismiss'), onSaved: action('saved') },
} satisfies Meta<typeof MatrixRecoveryKey>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NewKey: Story = {};

export const ReplacementKey: Story = { args: { replacement: { commit: async () => undefined, cancel: async () => undefined } } };

export const Offline: Story = { args: { offline: true } };
