import type { Meta, StoryFn } from '@storybook/preact';

import { screenDecorator } from '../../../.storybook/helpers';
import type { LeaveMessageProps } from './index';
import LeaveMessage from './index';

export default {
	title: 'Routes/Leave a message',
	component: LeaveMessage,
	decorators: [screenDecorator],
	parameters: {
		layout: 'centered',
	},
} satisfies Meta<LeaveMessageProps>;

const Template: StoryFn<LeaveMessageProps> = (args) => <LeaveMessage {...args} />;

export const Normal = Template.bind({});
Normal.storyName = 'normal';
