import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';

import { Avatar } from '../../Avatar';
import Message from '../Message';
import MessageBody from '../MessageBody';
import MessageContainer from '../MessageContainer';
import MessageHeader from '../MessageHeader';
import MessageLeftContainer from '../MessageLeftContainer';
import MessageName from '../MessageName';
import MessageNameContainer from '../MessageNameContainer';
import MessageTimestamp from '../MessageTimestamp';
import MessageUsername from '../MessageUsername';
import MessageDeliveryStatus from './MessageDeliveryStatus';
import MessageDeliveryStatusAction from './MessageDeliveryStatusAction';

export default {
	title: 'Message/MessageDeliveryStatus',
	component: MessageDeliveryStatus,
	subcomponents: { MessageDeliveryStatusAction },
	argTypes: {
		variant: { control: 'inline-radio', options: ['sending', 'queued', 'retrying', 'failed'] },
		children: { control: 'text' },
		actions: { control: false },
	},
} satisfies Meta<typeof MessageDeliveryStatus>;

type Story = StoryObj<typeof MessageDeliveryStatus>;

// The status takes its font from the message it sits under
const inAMessage: Story['decorators'] = [
	(Story) => (
		<Message>
			<MessageContainer>
				<Story />
			</MessageContainer>
		</Message>
	),
];

const retryNow = <MessageDeliveryStatusAction>Retry now</MessageDeliveryStatusAction>;

const retryOrDelete = (
	<>
		<MessageDeliveryStatusAction>Retry</MessageDeliveryStatusAction>
		<MessageDeliveryStatusAction variant='danger'>Delete</MessageDeliveryStatusAction>
	</>
);

export const Sending: Story = { decorators: inAMessage, args: { variant: 'sending', children: 'Sending…' } };

export const Queued: Story = { decorators: inAMessage, args: { variant: 'queued', children: "Queued. Sends when you're back online." } };

export const Retrying: Story = {
	decorators: inAMessage,
	args: { variant: 'retrying', children: "Couldn't send. Retrying in 4s", actions: retryNow },
};

export const Failed: Story = {
	decorators: inAMessage,
	args: { variant: 'failed', children: 'Not sent. Check your connection.', actions: retryOrDelete },
};

const avatar =
	'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><rect width="36" height="36" fill="%23156ff5"/></svg>';

const OwnMessage = ({
	time,
	body,
	isPending,
	isFailed,
	status,
}: {
	time: string;
	body: string;
	isPending?: boolean;
	isFailed?: boolean;
	status: ReactNode;
}) => (
	<Message isPending={isPending} isFailed={isFailed}>
		<MessageLeftContainer>
			<Avatar url={avatar} size='x36' />
		</MessageLeftContainer>
		<MessageContainer>
			<MessageHeader>
				<MessageNameContainer>
					<MessageName>Rafael Lima</MessageName>
					<MessageUsername>@rafael.lima</MessageUsername>
				</MessageNameContainer>
				<MessageTimestamp>{time}</MessageTimestamp>
			</MessageHeader>
			<MessageBody>{body}</MessageBody>
			{status}
		</MessageContainer>
	</Message>
);

// A failed message is no longer on its way: its body is not dimmed and its row is tinted
export const InARoom: Story = {
	render: () => (
		<>
			<OwnMessage
				time='10:03 AM'
				body='Freeze is Thursday.'
				isPending
				status={<MessageDeliveryStatus variant='sending'>Sending…</MessageDeliveryStatus>}
			/>
			<OwnMessage
				time='10:03 AM'
				body='QA sign-off is due Friday.'
				isPending
				status={
					<MessageDeliveryStatus variant='retrying' actions={retryNow}>
						Couldn’t send. Retrying in 4s
					</MessageDeliveryStatus>
				}
			/>
			<OwnMessage
				time='10:04 AM'
				body='Tag goes out Monday.'
				isFailed
				status={
					<MessageDeliveryStatus variant='failed' actions={retryOrDelete}>
						Not sent. Check your connection.
					</MessageDeliveryStatus>
				}
			/>
			<OwnMessage
				time='10:05 AM'
				body='Release notes are in the doc.'
				isPending
				status={<MessageDeliveryStatus variant='queued'>Queued. Sends when you’re back online.</MessageDeliveryStatus>}
			/>
		</>
	),
};
