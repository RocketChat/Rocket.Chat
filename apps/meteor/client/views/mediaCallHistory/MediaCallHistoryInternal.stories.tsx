import type { Meta, StoryObj } from '@storybook/react';
import { action } from 'storybook/actions';

import { contextualbarDecorator } from '../../stories/decorators';
import type { MediaCallHistoryInternalProps } from './MediaCallHistoryInternal';
import MediaCallHistoryInternal from './MediaCallHistoryInternal';

type CallData = MediaCallHistoryInternalProps['data'];

const startedAt = '2026-12-01T14:30:00.000Z';
const endedAt = '2026-12-01T14:42:05.000Z';

const callData = ({
	direction = 'outbound',
	state = 'ended',
	duration = 725,
	preventedBy,
}: {
	direction?: CallData['item']['direction'];
	state?: CallData['item']['state'];
	duration?: number;
	preventedBy?: CallData['call']['preventedBy'];
} = {}): CallData => ({
	item: {
		_id: 'history-item',
		_updatedAt: endedAt,
		uid: 'john.doe',
		ts: startedAt,
		callId: 'call-id',
		direction,
		state,
		type: 'media-call',
		external: false,
		duration,
		endedAt,
		contactId: 'jane.doe',
		contactName: 'Jane Doe',
		contactUsername: 'jane.doe',
		rid: 'direct-room',
	},
	call: {
		_id: 'call-id',
		_updatedAt: endedAt,
		service: 'webrtc',
		kind: 'direct',
		state: 'hangup',
		createdBy: { type: 'user', id: 'john.doe' },
		createdAt: startedAt,
		caller: { type: 'user', id: 'john.doe', contractId: 'contract', displayName: 'John Doe', username: 'john.doe' },
		callee: { type: 'user', id: 'jane.doe', displayName: 'Jane Doe', username: 'jane.doe', sipExtension: '1002' },
		ended: true,
		endedAt,
		expiresAt: endedAt,
		uids: ['john.doe', 'jane.doe'],
		features: ['audio'],
		...(preventedBy && { preventedBy }),
	},
});

export default {
	component: MediaCallHistoryInternal,
	parameters: {
		layout: 'fullscreen',
	},
	decorators: [contextualbarDecorator],
	args: {
		data: callData(),
		onClose: action('onClose'),
		openUserInfo: action('openUserInfo'),
	},
} satisfies Meta<typeof MediaCallHistoryInternal>;

type Story = StoryObj<typeof MediaCallHistoryInternal>;

export const Ended: Story = {};

export const NotAnswered: Story = {
	args: {
		data: callData({ direction: 'inbound', state: 'not-answered', duration: 0 }),
	},
};

export const PreventedByApp: Story = {
	args: {
		data: callData({
			state: 'prevented',
			duration: 0,
			preventedBy: { appId: 'compliance-app', appName: 'Compliance', text: 'Calls to this contact are blocked outside business hours.' },
		}),
	},
};
