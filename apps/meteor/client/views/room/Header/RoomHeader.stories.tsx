import type { IRoom } from '@rocket.chat/core-typings';
import type { Meta, StoryObj } from '@storybook/react';

import { createFakeRoom } from '../../../../tests/mocks/data';
import { appRoot } from '../../../stories/appRoot';
import { roomDecorator, roomToolboxDecorator } from '../../../stories/decorators';
import RoomHeader from './RoomHeader';

const room = (overrides: Partial<IRoom>) =>
	createFakeRoom({
		_id: 'room-design-system',
		name: 'design-system',
		fname: 'design-system',
		t: 'c',
		topic: undefined,
		prid: undefined,
		teamMain: undefined,
		teamId: undefined,
		encrypted: false,
		archived: false,
		...overrides,
	});

const withRoom = (overrides: Partial<IRoom>): Pick<Story, 'args' | 'decorators'> => {
	const value = room(overrides);
	return { args: { room: value }, decorators: [roomDecorator({ roomOverrides: value })] };
};

export default {
	tags: ['visual-regression'],
	component: RoomHeader,
	parameters: {
		layout: 'fullscreen',
		...appRoot((root) => root.withJohnDoe()),
	},
	decorators: [roomToolboxDecorator()],
} satisfies Meta<typeof RoomHeader>;

type Story = StoryObj<typeof RoomHeader>;

export const Channel: Story = withRoom({});

export const WithTopic: Story = withRoom({ topic: 'Tokens, components and the review queue for the design system' });

export const PrivateGroup: Story = withRoom({ _id: 'room-release-planning', name: 'release-planning', fname: 'release-planning', t: 'p' });

export const Encrypted: Story = {
	...withRoom({ _id: 'room-incident-review', name: 'incident-review', fname: 'incident-review', t: 'p', encrypted: true }),
	parameters: appRoot((root) => root.withJohnDoe().withSetting('E2E_Enable', true)),
};
