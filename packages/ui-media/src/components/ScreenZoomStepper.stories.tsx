import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';

import ScreenZoomStepper from './ScreenZoomStepper.js';

const noop = () => undefined;

const meta = {
	component: ScreenZoomStepper,
	decorators: [
		mockAppRoot()
			.withTranslations('en', 'core', {
				Zoom: 'Zoom',
				Zoom_in: 'Zoom in',
				Zoom_out: 'Zoom out',
				Reset_zoom: 'Reset zoom',
			})
			.buildStoryDecorator(),
		(Story) => <Story />,
	],
	args: { onZoomIn: noop, onZoomOut: noop, onReset: noop },
} satisfies Meta<typeof ScreenZoomStepper>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Unzoomed: Story = {
	args: { percent: 100, canZoomIn: true, canZoomOut: false },
};

export const Zoomed: Story = {
	args: { percent: 150, canZoomIn: true, canZoomOut: true },
};

export const FullyZoomedIn: Story = {
	args: { percent: 400, canZoomIn: false, canZoomOut: true },
};
