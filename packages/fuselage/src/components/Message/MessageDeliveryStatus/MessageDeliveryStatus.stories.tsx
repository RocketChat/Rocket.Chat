import type { Meta, StoryObj } from '@storybook/react';

import { Avatar } from '../../Avatar';
import { Button } from '../../Button';
import { ButtonGroup } from '../../ButtonGroup';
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

export default {
	title: 'Message/MessageDeliveryStatus',
	component: MessageDeliveryStatus,
	argTypes: {
		variant: { control: 'inline-radio', options: ['sending', 'queued', 'retrying', 'failed'] },
		children: { control: 'text' },
		actions: { control: false },
	},
} satisfies Meta<typeof MessageDeliveryStatus>;

type Story = StoryObj<typeof MessageDeliveryStatus>;

const retry = (
	<Button size='small' variant='secondary'>
		Retry now
	</Button>
);

const retryOrDelete = (
	<ButtonGroup small>
		<Button size='small' variant='secondary'>
			Retry
		</Button>
		<Button size='small' variant='secondary-danger'>
			Delete
		</Button>
	</ButtonGroup>
);

export const Sending: Story = { args: { variant: 'sending', children: 'Sending…' } };

export const Queued: Story = { args: { variant: 'queued', children: "Queued. Sends when you're back online" } };

export const Retrying: Story = {
	args: { variant: 'retrying', children: "Couldn't send. Retrying in 4 seconds", actions: retry },
};

export const Failed: Story = { args: { variant: 'failed', children: 'Not sent', actions: retryOrDelete } };

const avatar =
	'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><rect width="36" height="36" fill="%23bd5a8f"/></svg>';

export const InAMessage: Story = {
	render: () => (
		<Message isPending>
			<MessageLeftContainer>
				<Avatar url={avatar} size='x36' />
			</MessageLeftContainer>
			<MessageContainer>
				<MessageHeader>
					<MessageNameContainer>
						<MessageName>Rafael Lima</MessageName>
						<MessageUsername>@rafael.lima</MessageUsername>
					</MessageNameContainer>
					<MessageTimestamp>12:02 PM</MessageTimestamp>
				</MessageHeader>
				<MessageBody>Pushed the fix, can you take a look?</MessageBody>
				<MessageDeliveryStatus variant='failed' actions={retryOrDelete}>
					Not sent
				</MessageDeliveryStatus>
			</MessageContainer>
		</Message>
	),
};
