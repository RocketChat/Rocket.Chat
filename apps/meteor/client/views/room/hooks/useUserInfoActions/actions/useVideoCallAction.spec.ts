import type { IRoom } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { createFakeRoom, createFakeSubscription } from '../../../../../../tests/mocks/data';
import { useVideoCallAction } from './useVideoCallAction';

jest.mock('../../../contextualBar/VideoConference/hooks/useVideoConfWarning', () => ({
	useVideoConfWarning: () => jest.fn(),
}));

jest.mock('@rocket.chat/ui-video-conf', () => ({
	...jest.requireActual('@rocket.chat/ui-video-conf'),
	useVideoConfStartCall: () => jest.fn(),
	useVideoConfDispatchOutgoing: () => jest.fn(),
	useVideoConfLoadCapabilities: () => jest.fn(),
	useVideoConfIsCalling: () => false,
	useVideoConfIsRinging: () => false,
}));

const carol = { _id: 'carol', username: '@carol:rc2', federated: true };

type Setup = { matrixRTC: boolean; room?: IRoom; user?: typeof carol };

const renderAction = ({ matrixRTC, room, user = carol }: Setup) => {
	const root = mockAppRoot()
		.withJohnDoe()
		.withPermission('call-management')
		.withPermission('create-d')
		.withSetting('VideoConf_Enable_DMs', true)
		.withSetting('VideoConf_Conference_Window_Enabled', true)
		.withSetting('Federation_Service_MatrixRTC_Enabled', matrixRTC);

	if (room) {
		root.withRoom(room).withSubscription(createFakeSubscription({ rid: room._id, name: carol.username, t: 'd' }));
	}

	return renderHook(() => useVideoCallAction(user), { wrapper: root.build() });
};

const federatedDM = () =>
	createFakeRoom({ t: 'd', federated: true, federation: { version: 1, mrid: '!dm:rc2', origin: 'rc2' } } as Partial<IRoom>);

describe('with no room yet', () => {
	it('offers to call a federated user when MatrixRTC calls are on', () => {
		const { result } = renderAction({ matrixRTC: true });

		expect(result.current).toBeDefined();
	});

	// Their room would be a federated one, and nothing could carry the call there.
	it('does not offer to call a federated user otherwise', () => {
		const { result } = renderAction({ matrixRTC: false });

		expect(result.current).toBeUndefined();
	});

	// Only a Matrix DM can hold a call between servers; an XMPP user's DM would get a call nobody else hears of.
	it('does not offer to call a user of another federation', () => {
		const { result } = renderAction({ matrixRTC: true, user: { _id: 'dave', username: 'dave@xmpp.example', federated: true } });

		expect(result.current).toBeUndefined();
	});
});

describe('in their direct room', () => {
	it('offers the call where MatrixRTC calls are on', () => {
		const { result } = renderAction({ matrixRTC: true, room: federatedDM() });

		expect(result.current).toBeDefined();
	});

	it('does not offer it otherwise', () => {
		const { result } = renderAction({ matrixRTC: false, room: federatedDM() });

		expect(result.current).toBeUndefined();
	});

	// An XMPP DM is not marked federated, so it is offered a call as before, whatever MatrixRTC calls do.
	it.each([true, false])('leaves an XMPP DM as it was when MatrixRTC calls are %s', (matrixRTC) => {
		const xmppDM = createFakeRoom({
			t: 'd',
			xmppFederation: { version: 1, role: 'dm', with: 'dave@xmpp.example', origin: 'xmpp.example' },
		} as Partial<IRoom>);

		const { result } = renderAction({ matrixRTC, room: xmppDM, user: { _id: 'dave', username: 'dave@xmpp.example', federated: true } });

		expect(result.current).toBeDefined();
	});
});
