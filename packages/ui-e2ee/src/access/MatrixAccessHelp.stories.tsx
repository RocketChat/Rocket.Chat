import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import MatrixAccessHelp from './MatrixAccessHelp.js';

/** For someone who has neither another device nor the recovery key at hand. */
const meta = {
	component: MatrixAccessHelp,
	args: {
		initialStep: 'help',
		onVerify: action('verify'),
		onRecover: action('recover'),
		onReset: action('reset'),
		onClose: action('close'),
	},
} satisfies Meta<typeof MatrixAccessHelp>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Choices: Story = {};

export const FindKey: Story = { args: { initialStep: 'find' } };
