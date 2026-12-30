import {
	Avatar,
	Message,
	MessageBody,
	MessageContainer,
	MessageHeader,
	MessageLeftContainer,
	MessageName,
	MessageNameContainer,
	MessageTimestamp,
	MessageUsername,
} from '@rocket.chat/fuselage';
import {
	MessageComposer,
	MessageComposerAction,
	MessageComposerInput,
	MessageComposerToolbar,
	MessageComposerToolbarSubmit,
} from '@rocket.chat/ui-composer';
import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { action } from 'storybook/actions';

import ComposerOfflineHint from '../../views/room/composer/ComposerOfflineHint';
import type { MessageDeliveryStatusProps } from './MessageDeliveryStatus';
import MessageDeliveryStatus from './MessageDeliveryStatus';

const avatarUrl =
	'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="36" height="36"%3E%3Crect width="36" height="36" fill="%23156FF5"/%3E%3C/svg%3E';

export default {
	component: MessageDeliveryStatus,
	parameters: { layout: 'padded' },
} satisfies Meta<typeof MessageDeliveryStatus>;

type Story = StoryObj<typeof MessageDeliveryStatus>;

export const Sending: Story = {
	args: { status: 'sending' },
};

export const Retrying: Story = {
	args: { status: 'retrying', retryInSeconds: 4, onRetry: action('retry') },
};

export const Failed: Story = {
	args: {
		status: 'failed',
		onRetry: action('retry'),
		onDelete: action('delete'),
	},
};

export const Queued: Story = {
	args: { status: 'queued' },
};

const OwnMessage = ({
	pending,
	failed,
	time,
	children,
	status,
}: {
	pending?: boolean;
	failed?: boolean;
	time: string;
	children: ReactNode;
	status?: ReactNode;
}) => (
	<Message isPending={pending} isFailed={failed}>
		<MessageLeftContainer>
			<Avatar url={avatarUrl} size='x36' />
		</MessageLeftContainer>
		<MessageContainer>
			<MessageHeader>
				<MessageNameContainer>
					<MessageName>Rafael Lima</MessageName> <MessageUsername>@rafael.lima</MessageUsername>
				</MessageNameContainer>
				<MessageTimestamp>{time}</MessageTimestamp>
			</MessageHeader>
			<MessageBody>{children}</MessageBody>
			{status}
		</MessageContainer>
	</Message>
);

const statusOf = (props: MessageDeliveryStatusProps) => <MessageDeliveryStatus {...props} />;

// Every state as it shows in a room: the body of a message the server hasn't confirmed stays dimmed, except once it has failed
export const InARoom: Story = {
	render: () => (
		<div>
			<OwnMessage time='10:02 AM'>Sure, posting it now.</OwnMessage>
			<OwnMessage pending time='10:03 AM' status={statusOf({ status: 'sending' })}>
				Freeze is Thursday.
			</OwnMessage>
			<OwnMessage
				pending
				time='10:03 AM'
				status={statusOf({
					status: 'retrying',
					retryInSeconds: 4,
					onRetry: action('retry'),
				})}
			>
				QA sign-off is due Friday.
			</OwnMessage>
			<OwnMessage
				failed
				time='10:04 AM'
				status={statusOf({
					status: 'failed',
					onRetry: action('retry'),
					onDelete: action('delete'),
				})}
			>
				Tag goes out Monday.
			</OwnMessage>
		</div>
	),
};

// While offline the composer stays usable: what is sent waits in a queue, and its hint says so
export const Offline: Story = {
	render: () => (
		<div>
			<OwnMessage pending time='10:05 AM' status={statusOf({ status: 'queued' })}>
				Release notes draft is in the doc.
			</OwnMessage>
			<OwnMessage pending time='10:05 AM' status={statusOf({ status: 'queued' })}>
				Ping me if anything is missing.
			</OwnMessage>
			<ComposerOfflineHint queuedCount={2} />
			<MessageComposer>
				<MessageComposerInput placeholder='Message #release-planning' />
				<MessageComposerToolbar>
					<MessageComposerToolbarSubmit>
						<MessageComposerAction aria-label='Send' icon='send' variant='primary' />
					</MessageComposerToolbarSubmit>
				</MessageComposerToolbar>
			</MessageComposer>
		</div>
	),
};
