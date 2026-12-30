import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import RoomForeword from './body/RoomForeword/RoomForeword';
import RoomInviteBody from './body/RoomInviteBody';
import RoomE2EENotAllowed from './E2EESetup/RoomE2EENotAllowed';
import NotSubscribedRoom from './NotSubscribedRoom';
import RoomNotFound from './RoomNotFound';

const user = { _id: 'u1', username: 'john.doe' } as IUser;

const channel = { _id: 'r1', t: 'c', name: 'general', usernames: [] } as unknown as IRoom;

const directMessage = { _id: 'r2', t: 'd', usernames: ['john.doe', 'rocket.cat'], uids: ['u1', 'u2'] } as unknown as IRoom;

const meta = {
	title: 'Room/States',
	decorators: [
		mockAppRoot()
			.withEndpoint('GET', '/v1/users.info', () => ({
				user: {
					_id: 'u2',
					username: 'rocket.cat',
					name: 'Rocket Cat',
					_updatedAt: '',
					createdAt: '',
					roles: ['user'],
					type: 'user',
					active: true,
				},
			}))
			.buildStoryDecorator(),
		(Story) => (
			<div style={{ display: 'flex', flexDirection: 'column', width: 640, height: 480 }}>
				<Story />
			</div>
		),
	],
	parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const inMessageListItem: NonNullable<Story['decorators']> = [
	(Story) => (
		<div role='listitem'>
			<Story />
		</div>
	),
];

export const NotSubscribed: Story = { render: () => <NotSubscribedRoom rid='r1' reference='general' type='c' /> };

export const NotFound: Story = { render: () => <RoomNotFound /> };

export const E2EENotAllowed: Story = {
	render: () => (
		<RoomE2EENotAllowed
			icon='key'
			title='Enter your E2E password'
			subTitle='This room is end-to-end encrypted. Enter your password to read its messages.'
			action={action('action')}
			btnText='Enter password'
		/>
	),
};

export const Invite: Story = {
	render: () => (
		<RoomInviteBody
			inviter={{ _id: 'u2', username: 'rocket.cat', name: 'Rocket Cat' }}
			onAccept={action('onAccept')}
			onReject={action('onReject')}
		/>
	),
};

export const ChannelForeword: Story = { render: () => <RoomForeword user={user} room={channel} />, decorators: inMessageListItem };

export const DirectMessageForeword: Story = {
	render: () => <RoomForeword user={user} room={directMessage} />,
	decorators: inMessageListItem,
};
