import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { backedUp, backingUp, notSetUp } from '../testing/fixtures.js';
import RecoveryChecklist from './RecoveryChecklist.js';

/** What is left to do so that messages can be read on another device. */
const meta = {
	component: RecoveryChecklist,
	args: { tasks: [], nativeReady: false, status: notSetUp, onSelect: action('select'), onClose: action('close') },
} satisfies Meta<typeof RecoveryChecklist>;

export default meta;

type Story = StoryObj<typeof meta>;

export const BothEncryptions: Story = { args: { tasks: ['save', 'setup'] } };

export const MatrixOnly: Story = { args: { tasks: ['setup'] } };

export const NativeDone: Story = { args: { tasks: ['setup'], nativeReady: true } };

export const BackupPending: Story = { args: { nativeReady: true, matrixProgress: 'pending', status: backingUp } };

export const Finished: Story = { args: { nativeReady: true, matrixProgress: 'complete', status: backedUp } };
