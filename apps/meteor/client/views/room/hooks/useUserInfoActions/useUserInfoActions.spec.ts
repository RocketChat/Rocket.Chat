import type { IRoom, Serialized } from '@rocket.chat/core-typings';
import { inspectMatrixRoom, readMatrixDeviceStatus, resolveMatrixRoom, verifyMatrixIdentity } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { wakeMatrix } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';

import FakeRoomProvider from '../../../../../tests/mocks/client/FakeRoomProvider';
import { createFakeRoom, createFakeSubscription } from '../../../../../tests/mocks/data';
import { withMatrixClient } from '../../../../lib/e2ee/tests/withMatrixClient';
import { mapRoomFromApi } from '../../../../lib/utils/mapRoomFromApi';
import UserInfoWithData from '../../contextualBar/UserInfo/UserInfoWithData';
import UserCardProvider from '../../providers/UserCardProvider';
import UserCardWithData from '../../UserCard/UserCardWithData';
import { useUserInfoActions } from './useUserInfoActions';

jest.mock('@rocket.chat/e2ee-matrix/MatrixClient', () => ({
	readMatrixDeviceStatus: jest.fn(),
	inspectMatrixRoom: jest.fn(),
	MatrixDeviceRevokedError: class extends Error {},
	resolveMatrixRoom: jest.fn(),
	verifyMatrixIdentity: jest.fn(),
}));

function mockAction(content: string, type: string) {
	return () => ({ content, type, onClick: jest.fn() });
}

jest.mock('./actions/useVideoCallAction', () => ({ useVideoCallAction: mockAction('Video_call', 'communication') }));
jest.mock('./actions/useUserMediaCallAction', () => ({ useUserMediaCallAction: () => undefined }));
jest.mock('./actions/useAddUserAction', () => ({ useAddUserAction: () => undefined }));
jest.mock('./actions/useChangeOwnerAction', () => ({ useChangeOwnerAction: mockAction('Set_as_owner', 'privileges') }));
jest.mock('./actions/useChangeLeaderAction', () => ({ useChangeLeaderAction: mockAction('Set_as_leader', 'privileges') }));
jest.mock('./actions/useChangeModeratorAction', () => ({ useChangeModeratorAction: mockAction('Set_as_moderator', 'privileges') }));
jest.mock('./actions/useIgnoreUserAction', () => ({ useIgnoreUserAction: mockAction('Ignore', 'management') }));
jest.mock('./actions/useMuteUserAction', () => ({ useMuteUserAction: mockAction('Mute_user', 'management') }));
jest.mock('./actions/useBlockUserAction', () => ({ useBlockUserAction: () => undefined }));
jest.mock('./actions/useRemoveUserAction', () => ({ useRemoveUserAction: mockAction('Remove_from_room', 'moderation') }));
jest.mock('./actions/useBanUserAction', () => ({ useBanUserAction: mockAction('Ban', 'moderation') }));
jest.mock('./actions/useReportUser', () => ({ useReportUser: () => undefined }));

it('groups the menu as communication, management, room roles and moderation', () => {
	const { result } = renderHook(
		() => useUserInfoActions({ user: { _id: 'member-id', username: 'member' }, rid: 'room-1', isMember: true, size: 0 }),
		{ wrapper: mockAppRoot().withPermission('create-d').withPermission('view-moderation-console').wrap(withMatrixClient).build() },
	);

	expect(result.current.menuActions?.map(({ id, title, items }) => ({ id, title, items: items.map((item) => item.content) }))).toEqual([
		{ id: 'communication', title: '', items: ['Direct_Message', 'Video_call', 'Moderation_Action_View_reports'] },
		{ id: 'management', title: '', items: ['Mute_user', 'Ignore'] },
		{ id: 'privileges', title: 'Manage_room_roles', items: ['Set_as_owner', 'Set_as_leader', 'Set_as_moderator'] },
		{ id: 'moderation', title: '', items: ['Remove_from_room', 'Ban'] },
	]);
});

describe('Matrix member verification', () => {
	const userId = '@john:local';
	const peer = '@alice:remote.test:8448';
	const other = '@alice:elsewhere';
	const user = { _id: 'alice', username: peer, federated: true };
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const federation = { mrid: '!channel:local', origin: 'local', version: 1, encryption };
	const channel = createFakeRoom({ _id: 'channel', t: 'p', federated: true, federation });
	const directRoom: Serialized<IRoom> = {
		_id: 'dm',
		_updatedAt: new Date(0).toISOString(),
		t: 'd',
		u: { _id: 'john.doe', username: 'john' },
		msgs: 0,
		federated: true,
		federation: { ...federation, mrid: '!direct:local' },
		uids: ['john.doe', user._id],
		usernames: ['john', peer],
		usersCount: 2,
	};
	const dm = mapRoomFromApi(directRoom);
	const context = (room: IRoom, peers: string[]) => ({
		userId,
		peers,
		encryption,
		rid: room._id,
		roomId: room.federation?.mrid ?? '',
		deviceId: 'HOME',
		deviceRevision: 'revision',
		audience: 'audience',
		...(room === channel && { membership: 'membership' }),
	});
	const create = jest.fn(() => ({ room: { _id: dm._id, rid: dm._id, t: 'd' as const, usernames: dm.usernames } }));
	const navigate = jest.fn();
	const resolve = jest.mocked(resolveMatrixRoom);
	const verify = jest.mocked(verifyMatrixIdentity);

	beforeEach(() => {
		jest.clearAllMocks();
		jest.mocked(readMatrixDeviceStatus).mockResolvedValue({
			userId,
			currentDeviceId: 'HOME',
			devices: [{ deviceId: 'HOME', status: 'active', fingerprint: 'home' }],
		});
		jest
			.mocked(inspectMatrixRoom)
			.mockResolvedValue({ userId, devices: [{ userId: peer, deviceId: 'ALICE', verified: false }], changed: [] });
		resolve.mockImplementation(async (room) => context(room, room.t === 'p' ? [userId, other, peer] : [peer, userId]));
		verify.mockResolvedValue({ phase: 'idle', devices: [{ deviceId: 'ALICE', fingerprint: 'remote' }], verified: false });
	});

	const profile = ({
		room = channel,
		target = user,
		isMember = true,
		isInvited = false,
		canCreate = true,
		canView = true,
		existing = false,
		blocked = false,
		direct = directRoom,
	} = {}) => {
		const app = mockAppRoot()
			.withJohnDoe()
			.withRoom(room)
			.withRouter({ navigate })
			.withEndpoint('POST', '/v1/im.create', create)
			.withEndpoint('GET', '/v1/rooms.info', (params) => ({
				room: 'roomId' in params && params.roomId === dm._id ? direct : null,
			}));
		if (canCreate) app.withPermission('create-d');
		if (canView) app.withPermission('view-d-room');
		if (existing) app.withSubscription(createFakeSubscription({ t: 'd', rid: dm._id, name: peer, blocked }));
		const { result } = renderHook(() => useUserInfoActions({ user: target, rid: room._id, isMember, isInvited }), {
			wrapper: app.wrap(withMatrixClient).build(),
		});
		return result;
	};

	const open = async (options?: Parameters<typeof profile>[0]) => {
		const result = profile(options);
		const action = () => result.current.actions.find(([key]) => key === 'verifyUser')?.[1];
		await waitFor(() => expect(action()?.content).toBe('Federation_Matrix_Verify_user'));
		act(() => action()?.onClick());
	};

	it.each([
		{ source: 'DM title', room: dm, card: false },
		{ source: 'DM user card', room: dm, card: true },
		{ source: 'channel member profile', room: channel, card: false },
		{ source: 'channel user card', room: channel, card: true },
	])('opens the same verification flow from the $source', async ({ room, card }) => {
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withRoom(room)
			.withSubscription(createFakeSubscription({ t: 'd', rid: dm._id, name: peer }))
			.withPermission('view-d-room')
			.withRouter({ navigate })
			.withEndpoint('GET', '/v1/users.info', jest.fn().mockResolvedValue({ user: { ...user, roles: [] } }))
			.withEndpoint('GET', '/v1/rooms.roles', () => ({ roles: [] }))
			.withEndpoint('GET', '/v1/rooms.isMember', () => ({ isMember: true }))
			.withEndpoint('GET', '/v1/rooms.info', () => ({ room: directRoom }))
			.wrap(withMatrixClient)
			.build();
		const props = { rid: room._id, onClose: jest.fn() };
		render(
			card
				? createElement(UserCardWithData, { ...props, username: peer, onOpenUserInfo: jest.fn() })
				: createElement(UserInfoWithData, { ...props, uid: user._id }),
			{ wrapper },
		);
		await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_user' }));
		expect(await screen.findByTestId('matrix-verify-request')).toBeVisible();
		expect(verify.mock.calls).toEqual([[peer, { type: 'poll' }, dm]]);
		expect(navigate.mock.calls).toEqual(room.t === 'p' ? [[{ name: 'direct', params: { rid: dm._id } }]] : []);
	});

	it('opens the selected DM member’s card from their full profile without starting verification', async () => {
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withRoom(dm)
			.withPermission('view-d-room')
			.withEndpoint('GET', '/v1/users.info', jest.fn().mockResolvedValue({ user: { ...user, roles: [] } }))
			.withEndpoint('GET', '/v1/rooms.roles', () => ({ roles: [] }))
			.withEndpoint('GET', '/v1/rooms.isMember', () => ({ isMember: true }))
			.wrap((children) => createElement(FakeRoomProvider, { roomOverrides: dm }, createElement(UserCardProvider, null, children)))
			.wrap(withMatrixClient)
			.build();
		render(createElement(UserInfoWithData, { rid: dm._id, uid: user._id, onClose: jest.fn() }), { wrapper });
		await userEvent.click(await screen.findByRole('button', { name: 'User_card' }));
		await waitFor(() => expect(screen.getByRole('dialog', { name: 'User_card' })).toHaveTextContent(peer));
		expect(verify).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it('shows live Matrix trust separately from profile email verification, and views trust without sending a request', async () => {
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withRoom(dm)
			.withPermission('view-d-room')
			.withEndpoint('GET', '/v1/users.info', jest.fn().mockResolvedValue({ user: { ...user, roles: [] } }))
			.withEndpoint('GET', '/v1/rooms.roles', () => ({ roles: [] }))
			.withEndpoint('GET', '/v1/rooms.isMember', () => ({ isMember: true }))
			.wrap(withMatrixClient)
			.build();
		render(createElement(UserInfoWithData, { rid: dm._id, uid: user._id, onClose: jest.fn() }), { wrapper });
		expect(await screen.findByText('E2E_room_matrix_identity')).toBeVisible();
		expect(await screen.findByText('Not_verified')).toBeVisible();
		const devices = [{ userId: peer, deviceId: 'ALICE', verified: true }];
		jest.mocked(inspectMatrixRoom).mockResolvedValue({ userId, devices, changed: [peer] });
		wakeMatrix();
		expect(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_again' })).toBeVisible();
		expect(screen.getByText('E2E_room_identity_changed')).toBeVisible();
		jest.mocked(inspectMatrixRoom).mockResolvedValue({ userId, devices, changed: [] });
		wakeMatrix();
		await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_view' }));
		expect(await screen.findByText('E2E_room_devices_description')).toBeVisible();
		expect(verify).not.toHaveBeenCalled();
		expect(create).not.toHaveBeenCalled();
	});

	it.each(['unsigned', 'own-change', 'left'])('keeps details but suppresses verification for a %s member state', async (state) => {
		jest.mocked(inspectMatrixRoom).mockResolvedValue({
			userId,
			changed: state === 'own-change' ? [userId] : [],
			devices:
				state === 'left'
					? []
					: [{ userId: peer, deviceId: 'ALICE', verified: false, ...(state === 'unsigned' && { unsigned: true as const }) }],
		});
		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withRoom(channel)
			.withPermission('view-d-room')
			.withPermission('create-d')
			.wrap(withMatrixClient)
			.build();
		const { result } = renderHook(() => useUserInfoActions({ user, rid: channel._id, isMember: true, size: 0 }), { wrapper });
		await waitFor(() => expect(result.current.matrixIdentity).toBeDefined());
		const labels = result.current.menuActions?.flatMap(({ items }) => items.map(({ content }) => content));
		expect(labels).toContain('E2E_room_details');
		expect(labels).not.toContain('Federation_Matrix_Verify_user');
	});

	it('offers verification in the current DM independently of the message shortcut, without creating or navigating', async () => {
		await open({ room: dm, existing: true, canCreate: false });
		expect(await screen.findByTestId('matrix-verify-request')).toBeVisible();
		expect(verify.mock.calls).toEqual([[peer, { type: 'poll' }, dm]]);
		expect(create).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it('rejects a stale DM profile instead of starting verification with another member', async () => {
		resolve.mockResolvedValueOnce(context(dm, [userId, other]));
		await open({ room: dm, existing: true });
		expect(await screen.findByText('Federation_Matrix_Verify_dm_unavailable')).toBeVisible();
		expect(verify).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
	});

	it('lets the user cancel before inviting someone into a new DM', async () => {
		await open();
		await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
		expect(create).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
		expect(verify).not.toHaveBeenCalled();
	});

	it('reuses a subscribed DM without create permission and requires consent for the exact selected MXID', async () => {
		await open({ existing: true, canCreate: false });
		const request = await screen.findByTestId('matrix-verify-request');
		expect(navigate).toHaveBeenCalledWith({ name: 'direct', params: { rid: dm._id } });
		expect(create).not.toHaveBeenCalled();
		expect(verify).toHaveBeenCalledTimes(1);
		expect(verify).toHaveBeenCalledWith(peer, { type: 'poll' }, dm);
		expect(request).toHaveAccessibleDescription('Federation_Matrix_Verify_timeline_notice');
		await userEvent.click(request);
		expect(verify).toHaveBeenLastCalledWith(peer, { type: 'requestRoom', timeline: true }, dm);
	});

	it('waits for the invitee to join, then offers the request without reloading or auto-sending', async () => {
		resolve.mockResolvedValueOnce(context(channel, [userId, peer])).mockResolvedValueOnce(context(dm, [userId]));
		await open();
		const invite = await screen.findByRole('button', { name: 'Federation_Matrix_Verify_invite_action' });
		expect(create).not.toHaveBeenCalled();
		await userEvent.click(invite);
		expect(await screen.findByText('Federation_Matrix_Verify_waiting_join')).toBeVisible();
		expect(create).toHaveBeenCalledWith({ username: peer });
		expect(navigate).toHaveBeenCalledWith({ name: 'direct', params: { rid: dm._id } });
		expect(verify).not.toHaveBeenCalled();
		expect(screen.queryByTestId('matrix-verify-request')).not.toBeInTheDocument();
		expect(await screen.findByTestId('matrix-verify-request', undefined, { timeout: 5000 })).toBeVisible();
		expect(create).toHaveBeenCalledTimes(1);
		expect(navigate).toHaveBeenCalledTimes(1);
		expect(verify).toHaveBeenCalledTimes(1);
		expect(verify).toHaveBeenCalledWith(peer, { type: 'poll' }, dm);
	});

	it.each([
		{ target: { ...user, federated: false } },
		{ target: { ...user, username: 'alice' } },
		{ target: { ...user, _id: 'john.doe' } },
		{ isMember: false },
		{ isInvited: true },
		{ canCreate: false },
		{ canView: false },
		{ room: dm, isInvited: true },
		{ room: dm, canView: false },
		{ room: dm, existing: true, blocked: true },
		{ room: dm, target: { ...user, _id: 'different' } },
		{ room: { ...dm, uids: ['john.doe', user._id, 'other'] } },
		{ room: { ...dm, usernames: ['john', other] } },
		{ room: { ...channel, t: 'c' as const } },
		{ room: { ...channel, encrypted: true } },
		{ room: { ...channel, federation: { ...federation, encryption: { algorithm: 'unsupported' } } } },
	])('does not offer verification outside a permitted Matrix membership (%#)', (options) => {
		expect(profile(options).current.actions.some(([key]) => key === 'verifyUser')).toBe(false);
		expect(readMatrixDeviceStatus).not.toHaveBeenCalled();
		expect(create).not.toHaveBeenCalled();
		expect(verify).not.toHaveBeenCalled();
	});

	it('checks an unmarked channel and only offers verification after Matrix confirms encryption', async () => {
		const room = { ...channel, federation: { ...federation, encryption: undefined } };
		resolve.mockResolvedValueOnce(undefined);
		const clear = profile({ room });
		await waitFor(() => expect(resolve).toHaveBeenCalledWith(room));
		expect(readMatrixDeviceStatus).not.toHaveBeenCalled();
		expect(clear.current.actions.some(([key]) => key === 'verifyUser')).toBe(false);
		const encrypted = profile({ room });
		await waitFor(() => expect(encrypted.current.actions.some(([key]) => key === 'verifyUser')).toBe(true));
	});

	it('rejects a stale channel membership before creating any DM', async () => {
		resolve.mockResolvedValueOnce(context(channel, [userId, other]));
		await open();
		await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_invite_action' }));
		expect(await screen.findByText('Federation_Matrix_Verify_member_unavailable')).toBeVisible();
		expect(create).not.toHaveBeenCalled();
		expect(navigate).not.toHaveBeenCalled();
		expect(verify).not.toHaveBeenCalled();
	});

	it.each([
		{ ...directRoom, encrypted: true },
		{ ...directRoom, federated: false },
		{ ...directRoom, t: 'p' as const },
		{ ...directRoom, federation },
		{ ...directRoom, uids: ['john.doe', 'somebody-else'] },
		{ ...directRoom, uids: ['john.doe', user._id, 'another-member'] },
	])('rejects an incompatible direct room before opening it (%#)', async (direct) => {
		await open({ direct, existing: true });
		expect(await screen.findByText('Federation_Matrix_Verify_dm_unavailable')).toBeVisible();
		expect(navigate).not.toHaveBeenCalled();
		expect(verify).not.toHaveBeenCalled();
	});

	it('shows a device approval error instead of waiting for an invite or downgrading encryption', async () => {
		resolve.mockResolvedValueOnce(context(channel, [userId, peer])).mockRejectedValueOnce(new Error('Matrix device pending'));
		await open();
		await userEvent.click(await screen.findByRole('button', { name: 'Federation_Matrix_Verify_invite_action' }));
		expect(await screen.findByText('Federation_Matrix_Device_pending')).toBeVisible();
		expect(screen.queryByText('Federation_Matrix_Verify_waiting_join')).not.toBeInTheDocument();
		expect(verify).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(await screen.findByTestId('matrix-verify-request')).toBeVisible();
		expect(create).toHaveBeenCalledTimes(1);
	});

	it('does not follow a different Matrix peer when the selected invitee has not joined', async () => {
		resolve.mockResolvedValueOnce(context(channel, [userId, peer])).mockResolvedValueOnce(context(dm, [userId, other]));
		await open({ existing: true });
		expect(await screen.findByText('Federation_Matrix_Verify_dm_unavailable')).toBeVisible();
		expect(navigate).not.toHaveBeenCalled();
		expect(verify).not.toHaveBeenCalled();
	});
});
