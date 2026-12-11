import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';

import FullscreenButton from './FullscreenButton.js';

const noop = () => undefined;

const meta = {
	component: FullscreenButton,
	decorators: [
		mockAppRoot()
			.withTranslations('en', 'core', {
				Fullscreen: 'Fullscreen',
				Exit_fullscreen: 'Exit fullscreen',
			})
			.buildStoryDecorator(),
		(Story) => <Story />,
	],
} satisfies Meta<typeof FullscreenButton>;

export default meta;

type Story = StoryObj<typeof meta>;

// Toggles itself, so there is nothing to set from the controls
export const FullscreenButtonStory: StoryObj<typeof FullscreenButton> = {
	parameters: { controls: { disable: true } },
	render: function Render() {
		const [fullscreen, setFullscreen] = useState(false);
		return <FullscreenButton fullscreen={fullscreen} onToggle={() => setFullscreen(!fullscreen)} />;
	},
};

export const Fullscreen: Story = {
	args: {
		fullscreen: true,
		onToggle: noop,
	},
};
