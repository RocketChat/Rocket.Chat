import type { Meta, StoryObj } from '@storybook/react';
import { useTranslation } from 'react-i18next';
import { action } from 'storybook/actions';
import { userEvent, within } from 'storybook/test';

import type { BuildVideoCallMenuItemsInput } from './buildVideoCallMenuItems';
import { buildVideoCallMenuItems } from './buildVideoCallMenuItems';
import VideoCallMenu from './VideoCallMenu';

const PHONE_VIEWPORTS = {
	phone: { name: 'Phone', styles: { width: '375px', height: '812px' } },
} as const;

type VideoCallMenuStoryArgs = Omit<BuildVideoCallMenuItemsInput, 'onStart' | 'onOpenTab' | 't'>;

/** The room header's video call button and its menu, fed by the real entry builder with every handler logged. */
const VideoCallMenuStory = (input: VideoCallMenuStoryArgs) => {
	const { t } = useTranslation();

	const onStart = action('onStart');

	return (
		<VideoCallMenu
			title={t('Video_call')}
			onStart={input.canStart ? onStart : undefined}
			items={buildVideoCallMenuItems({ ...input, onStart, onOpenTab: action('onOpenTab'), t })}
		/>
	);
};

/** Opens the menu from its own trigger, or from the whole button where there is no start to split it from. */
const openMenu = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
	const buttons = await within(canvasElement).findAllByRole('button');
	await userEvent.click(buttons[buttons.length - 1]);
};

const meta = {
	component: VideoCallMenuStory,
	args: {
		canStart: true,
		tabs: ['links', 'history'],
	},
	play: openMenu,
} satisfies Meta<typeof VideoCallMenuStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Without call-management, or where a call cannot start now, the room's calls are still reachable. */
export const WithoutPermission: Story = {
	args: { canStart: false },
};

/** A provider that runs calls outside Rocket.Chat has no links. */
export const WithoutLinks: Story = {
	args: { tabs: ['history'] },
};

/** A license without the call history. */
export const WithoutHistory: Story = {
	args: { tabs: ['links'] },
};

export const OnPhone: Story = {
	parameters: { viewport: { options: PHONE_VIEWPORTS } },
	globals: { viewport: { value: 'phone', isRotated: false } },
};
