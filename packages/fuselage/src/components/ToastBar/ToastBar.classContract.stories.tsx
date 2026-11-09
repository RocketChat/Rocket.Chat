import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn } from 'storybook/test';

import ToastBar from './ToastBar.js';
import { classContract } from '../../testing/g0.js';

// The class contract of ToastBar composed from Item parts.
export default {
	title: 'Characterization/ToastBarClassContract',
	component: ToastBar,
	tags: ['g0', '!autodocs'],
	parameters: { layout: 'centered' },
} satisfies Meta<typeof ToastBar>;

type Story = StoryObj<typeof ToastBar>;

const onClose = fn();

const everyVariation = (
	<>
		<ToastBar>Info</ToastBar>
		<ToastBar variant='success' onClose={onClose}>
			Success
		</ToastBar>
		<ToastBar variant='error' isPaused>
			Error
		</ToastBar>
	</>
);

export const ClassContract: Story = {
	render: () => everyVariation,
	play: async ({ canvasElement }) => {
		const box = 'rcx-box rcx-box--full';
		const item = 'rcx-item rcx-item--align-start rcx-item--inset-block-lg rcx-item--inset-md rcx-item--multiline';
		await expect(classContract(canvasElement)).toBe(
			[
				`root > div[0]: ${item} rcx-toastbar rcx-toastbar--info`,
				'root > div[0] > div[0]: rcx-item__media rcx-item__media--icon rcx-toastbar__icon--info',
				`root > div[0] > div[0] > i: ${box} rcx-icon rcx-icon--name-info`,
				'root > div[0] > div[1]: rcx-item__content',
				'root > div[0] > div[2]: rcx-toastbar_progressbar',
				`root > div[1]: ${item} rcx-toastbar rcx-toastbar--success`,
				'root > div[1] > div[0]: rcx-item__media rcx-item__media--icon rcx-toastbar__icon--success',
				`root > div[1] > div[0] > i: ${box} rcx-icon rcx-icon--name-circle-check`,
				'root > div[1] > div[1]: rcx-item__content',
				'root > div[1] > div[2]: rcx-item__actions',
				`root > div[1] > div[2] > button: ${box} rcx-button rcx-button--icon rcx-button--mini-square rcx-button--square`,
				`root > div[1] > div[2] > button > span > i: ${box} rcx-icon rcx-icon--name-cross`,
				'root > div[1] > div[3]: rcx-toastbar_progressbar',
				`root > div[2]: ${item} rcx-toastbar rcx-toastbar--error`,
				'root > div[2] > div[0]: rcx-item__media rcx-item__media--icon rcx-toastbar__icon--error',
				`root > div[2] > div[0] > i: ${box} rcx-icon rcx-icon--name-ban`,
				'root > div[2] > div[1]: rcx-item__content',
				'root > div[2] > div[2]: rcx-toastbar_progressbar rcx-toastbar_progressbar--paused',
			].join('\n'),
		);
	},
};
