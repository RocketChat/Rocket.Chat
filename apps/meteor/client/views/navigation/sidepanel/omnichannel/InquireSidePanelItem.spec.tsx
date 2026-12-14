import type { IMessage } from '@rocket.chat/core-typings';
import { LivechatInquiryStatus } from '@rocket.chat/core-typings';
import { parse } from '@rocket.chat/message-parser';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import InquireSidePanelItem from './InquireSidePanelItem';
import { createFakeMessage } from '../../../../../tests/mocks/data';
import type { LivechatInquiryLocalRecord } from '../../../../hooks/useLivechatInquiryStore';

jest.mock('../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { getRoomName: () => 'Alice', getRouteLink: () => '/live/room-id' },
}));
jest.mock('./SidePanelOmnichannelBadges', () => ({ __esModule: true, default: () => null }));
jest.mock('../SidepanelItem/RoomMenu', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../omnichannel/hooks/useOmnichannelPriorities', () => ({ useOmnichannelPriorities: () => ({ enabled: false }) }));

const queuedWith = (lastMessage: Partial<IMessage>) =>
	({
		_id: 'inquiry-id',
		rid: 'room-id',
		t: 'l',
		name: 'Alice',
		status: LivechatInquiryStatus.QUEUED,
		v: { _id: 'visitor-id' },
		lastMessage: createFakeMessage({ u: { _id: 'visitor-id', username: 'guest-1', name: 'Alice' }, ...lastMessage }),
	}) as LivechatInquiryLocalRecord;

describe('InquireSidePanelItem', () => {
	const appRoot = mockAppRoot().build();

	it('should preview the last message after its sender', () => {
		render(<InquireSidePanelItem room={queuedWith({ msg: 'Hello' })} />, { wrapper: appRoot });

		expect(screen.getByText('Alice: Hello')).toBeInTheDocument();
	});

	it('should leave the preview out when the last message has no printable text', () => {
		render(<InquireSidePanelItem room={queuedWith({ msg: '---', md: parse('---') })} />, { wrapper: appRoot });

		expect(screen.queryByText(/Alice:/)).not.toBeInTheDocument();
	});
});
