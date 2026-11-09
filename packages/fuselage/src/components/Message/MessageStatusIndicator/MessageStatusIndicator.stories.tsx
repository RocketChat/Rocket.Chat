import type { Meta, StoryObj } from '@storybook/react';

import { Avatar } from '../../Avatar/index.js';
import { Box } from '../../Box/index.js';
import Message from '../Message.js';
import MessageBody from '../MessageBody.js';
import MessageContainer from '../MessageContainer.js';
import { MessageDivider } from '../MessageDivider/index.js';
import MessageHeader from '../MessageHeader.js';
import MessageLeftContainer from '../MessageLeftContainer.js';
import MessageName from '../MessageName.js';
import MessageNameContainer from '../MessageNameContainer.js';
import MessageReactions, { MessageReaction, MessageReactionAction, MessageReactionCounter } from '../MessageReactions/index.js';
import MessageRole from '../MessageRole.js';
import MessageTimestamp from '../MessageTimestamp.js';
import { MessageToolbar, MessageToolbarItem } from '../MessageToolbar/index.js';
import MessageUsername from '../MessageUsername.js';
import MessageStatusIndicator from './MessageStatusIndicator.js';
import MessageStatusIndicatorItem from './MessageStatusIndicatorItem.js';
import RevealedMessageToolbarWrapper from '../MessageToolbar/RevealedMessageToolbarWrapper.js';

export default {
	title: 'Message/MessageStatusIndicator',
	component: MessageStatusIndicator,
	subcomponents: {
		MessageStatusIndicatorItem,
	},
	argTypes: {
		children: {
			control: false,
			description: 'Status items content, composed from MessageStatusIndicatorItem subcomponents.',
			table: { category: 'Content' },
		},
	},
} satisfies Meta<typeof MessageStatusIndicator>;

type Story = StoryObj<typeof MessageStatusIndicator>;

export const Default: Story = {
	render: () => (
		<Box>
			<MessageDivider>May, 24, 2020</MessageDivider>
			<Message clickable>
				<MessageLeftContainer>
					<Avatar
						url='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC
                4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMj
                IyMjIyMjIyMjIyMjIyMjL/wAARCAAoACgDASIAAhEBAxEB/8QAGwAAAgIDAQAAAAAAAAAAAAAAAAcEBgIDBQj/xAAuEAACAQQAAwcEAQUAAA
                AAAAABAgMABAUREiExBhMUIkFRYQcWcYGhFTJSgpH/xAAYAQADAQEAAAAAAAAAAAAAAAACAwQBAP/EAB4RAAIBBQEBAQAAAAAAAAAAAAABAg
                MREiExE0HR/9oADAMBAAIRAxEAPwBuXuIkhBuMe5ib/AHQP49q4L3mLitryTLTSpOiHQI5k/HzXa/qbFOEudVTu1dumWvcTaNCZYZ7vU6g6L
                xqjOU/24dfs1Ouh9FnkMpd3Reeyx83hAxZZEhkdV9/MBrX71WGPvJcqrJBGveKATtuXXqNU0pu02bTHXD/AGvJAluyxxRd6F4x00o+NdKoVr
                jbzJdvVe1t5cVLc2ck8qjnohgpPtz2v7G6JtPQ2VJwjlcw+37mchpnK6GtIuv5NFWeTsLNPvxWTvpfjvOEfwKKzEVkSct2vscS/BIzSN0YRk
                eX81UpPqO8masJETu7OOccY4dswYFQeftv096XV5knuJGdm2T1+agvMXj8jEaHX905QihabvcbuS7X566mLWLwSY8PuRnk/u4eZ0deTl71Ef
                6hY+0yM88TzeNZY4luYwpVYyduOfrvhPTnr0pXSX9y5mCsyJMdyxxvwq599em+taItqCSNc90ChvZRUruUcT0JiO18Elpk7t8v41LWzacxkB
                SuvjQ/FFJayjDWrCTepAQ2vUH0oo/Jk3ovpwJJeVCP5CN+lFFaaMqy+nAyuChvrTI2kN9JAsi2ZOy4IBHMnkSCP+iqBexSWdxLazoUljJVlP
                UH2oorkV10pRc7b1zXb/hZOzuJvM86QWEXeELxOzHSIPcmiiiunVlF2RNTpRkrs//Z'
						size='x36'
					/>
				</MessageLeftContainer>
				<MessageContainer>
					<MessageHeader>
						<MessageNameContainer>
							<MessageName>Haylie George</MessageName> <MessageUsername>@haylie.george</MessageUsername>
						</MessageNameContainer>
						<MessageRole>Admin</MessageRole>
						<MessageRole>User</MessageRole>
						<MessageRole>Owner</MessageRole>
						<MessageTimestamp>12:00 PM</MessageTimestamp>
						<MessageStatusIndicator>
							<MessageStatusIndicatorItem name='star' color='status-font-on-success' />
							<MessageStatusIndicatorItem name='star' color='status-font-on-danger' />
							<MessageStatusIndicatorItem name='star' color='status-font-on-warning' />
							<MessageStatusIndicatorItem name='star' color='status-font-on-info' />
							<MessageStatusIndicatorItem name='star-filled' data-title='starred' />
						</MessageStatusIndicator>
					</MessageHeader>
					<MessageBody>
						Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat a duis aute irure
						dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Consectetur adipiscing elit, sed do
						eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam...
					</MessageBody>
					<MessageReactions>
						<MessageReaction>
							<MessageReactionCounter counter={1} />
						</MessageReaction>
						<MessageReaction>
							<MessageReactionCounter counter={2} />
						</MessageReaction>
						<MessageReaction>
							<MessageReactionCounter counter={3} />
						</MessageReaction>
						<MessageReactionAction />
					</MessageReactions>
				</MessageContainer>
				<RevealedMessageToolbarWrapper>
					<MessageToolbar>
						<MessageToolbarItem icon='quote' />
						<MessageToolbarItem icon='clock' />
						<MessageToolbarItem icon='thread' />
					</MessageToolbar>
				</RevealedMessageToolbarWrapper>
			</Message>
			<Message className='customclass' clickable sequential>
				<MessageLeftContainer>
					<MessageStatusIndicator>
						<MessageStatusIndicatorItem name='star-filled' />
						<MessageStatusIndicatorItem name='star-filled' />
						<MessageStatusIndicatorItem name='star-filled' />
						<MessageStatusIndicatorItem name='star-filled' />
						<MessageStatusIndicatorItem name='star-filled' data-title='starred' />
					</MessageStatusIndicator>
				</MessageLeftContainer>
				<MessageContainer>
					<MessageBody>Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua</MessageBody>
				</MessageContainer>
				<RevealedMessageToolbarWrapper>
					<MessageToolbar>
						<MessageToolbarItem icon='quote' />
						<MessageToolbarItem icon='clock' />
						<MessageToolbarItem icon='thread' />
					</MessageToolbar>
				</RevealedMessageToolbarWrapper>
			</Message>
			<Message className='customclass' clickable sequential>
				<MessageLeftContainer>
					<MessageStatusIndicator>
						<MessageStatusIndicatorItem name='star-filled' />
					</MessageStatusIndicator>
				</MessageLeftContainer>
				<MessageContainer>
					<MessageBody>Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua</MessageBody>
				</MessageContainer>
				<RevealedMessageToolbarWrapper>
					<MessageToolbar>
						<MessageToolbarItem icon='quote' />
						<MessageToolbarItem icon='clock' />
						<MessageToolbarItem icon='thread' />
					</MessageToolbar>
				</RevealedMessageToolbarWrapper>
			</Message>
		</Box>
	),
};
