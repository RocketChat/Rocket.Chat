import type { Meta, StoryObj } from '@storybook/react';
import { useTranslation } from 'react-i18next';
import { action } from 'storybook/actions';
import { userEvent, within } from 'storybook/test';

import VideoCallMenu from './VideoCallMenu';
import type { BuildVideoCallMenuItemsInput } from './buildVideoCallMenuItems';
import { buildVideoCallMenuItems } from './buildVideoCallMenuItems';

const PHONE_VIEWPORTS = {
	phone: { name: 'Phone', styles: { width: '375px', height: '812px' } },
} as const;

type VideoCallMenuStoryArgs = Omit<BuildVideoCallMenuItemsInput, 'onStart' | 'onOpenTab' | 't'>;

/** The room header's video call button, fed by the real entry builder with every handler logged. */
const VideoCallMenuStory = (input: VideoCallMenuStoryArgs) => {
	const { t } = useTranslation();

	return (
		<VideoCallMenu
			title={t('Video_call')}
			items={buildVideoCallMenuItems({ ...input, onStart: action('onStart'), onOpenTab: action('onOpenTab'), t })}
		/>
	);
};

const openMenu = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
	await userEvent.click(await within(canvasElement).findByRole('button'));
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

/** Without call-management the room's calls are still reachable. */
export const WithoutPermission: Story = {
	args: { canStart: false },
};

export const StartRefused: Story = {
	args: { startRefusal: 'Join the room to start a call' },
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
