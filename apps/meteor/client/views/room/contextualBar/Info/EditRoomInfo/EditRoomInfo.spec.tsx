import type { IRoomWithRetentionPolicy } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import EditRoomInfo from './EditRoomInfo';
import { createFakeRoom } from '../../../../../../tests/mocks/data';

jest.mock('../../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: {
		getRoomDirectives: () => ({
			allowRoomSettingChange: () => true,
		}),
		getRoomName: (_t: string, room: { name?: string }) => room.name ?? 'test-room',
	},
}));

jest.mock('../../../../admin/ABAC/hooks/useIsABACManagedRoom', () => ({
	useIsABACManagedRoom: (room: { abacAttributes?: unknown[] }) => Boolean(room.abacAttributes?.length),
}));

jest.mock('../../../../../components/avatar/RoomAvatarEditor', () => ({
	__esModule: true,
	default: () => null,
}));

const noop = () => undefined;

const createRoom = (sysMes?: string[]) =>
	createFakeRoom<IRoomWithRetentionPolicy>({
		t: 'c',
		name: 'test-room',
		...(sysMes && { sysMes: sysMes as IRoomWithRetentionPolicy['sysMes'] }),
	});

const buildAppRoot = (saveFn: jest.Mock, room: IRoomWithRetentionPolicy) =>
	mockAppRoot()
		.withJohnDoe()
		.withPermission('edit-room')
		.withEndpoint('POST', '/v1/rooms.saveRoomSettings', saveFn as never)
		.withEndpoint('POST', '/v1/rooms.changeArchivationState', () => ({ success: true }) as never)
		.withEndpoint('GET', '/v1/rooms.nameExists', () => ({ exists: false }) as never)
		.withSetting('UTF8_Channel_Names_Validation', '[0-9a-zA-Z-_.]+')
		.withSetting('UI_Allow_room_names_with_special_chars', true)
		.withSetting('RetentionPolicy_Enabled', false)
		.withTranslations('en', 'core', {
			Save: 'Save',
			Hide_System_Messages: 'Hide system messages',
			Advanced_settings: 'Advanced settings',
			Select_messages_to_hide: 'Select messages to hide',
			XMPP_Whois_Moderators_Only: "Show members' addresses to moderators only",
		})
		.withRoom(room)
		.build();

const openAdvancedSettings = async () => {
	await userEvent.click(await screen.findByRole('button', { name: /Advanced settings/i }));
};

const findHideSysMesToggle = () => screen.findByLabelText(/Hide system messages/i);

const clickSave = async () => {
	await userEvent.click(screen.getByRole('button', { name: 'Save' }));
};

const removeSystemMessageChip = async (translationKey: string) => {
	const chip = screen.getByRole('button', { name: new RegExp(translationKey, 'i') });
	await userEvent.click(chip);
};

const selectSystemMessageOption = async (translationKey: string) => {
	const trigger = screen.getByRole('combobox', { name: /Select messages to hide/i });
	await userEvent.click(trigger);

	const listboxes = await screen.findAllByRole('listbox', { hidden: true });
	const listbox = listboxes.find((el) => within(el).queryAllByRole('option', { hidden: true }).length > 0);

	if (!listbox) {
		throw new Error('Could not find a listbox containing options');
	}

	const option = within(listbox)
		.getAllByRole('option', { hidden: true })
		.find((element) => within(element).queryByText(translationKey));
	if (!option) {
		throw new Error(`Could not find option with text "${translationKey}"`);
	}
	await userEvent.click(option);
};

it('should send systemMessages: [] when hideSysMes is toggled OFF', async () => {
	const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
	const room = createRoom(['au', 'ru']);

	render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
	await openAdvancedSettings();

	const toggle = await findHideSysMesToggle();
	expect(toggle).toBeChecked();

	await userEvent.click(toggle);
	expect(toggle).not.toBeChecked();

	await clickSave();
	await waitFor(() => expect(saveFn).toHaveBeenCalled());

	expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ systemMessages: [] }));
});

it('should send selected systemMessages when user selects message types to hide', async () => {
	const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
	const room = createRoom();

	render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
	await openAdvancedSettings();

	const toggle = await findHideSysMesToggle();
	await userEvent.click(toggle);
	expect(toggle).toBeChecked();

	await selectSystemMessageOption('Message_HideType_au');

	await clickSave();
	await waitFor(() => expect(saveFn).toHaveBeenCalled());

	expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ systemMessages: expect.arrayContaining(['au']) }));
});

it('should send existing systemMessages when toggle is turned ON without changing selection', async () => {
	const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
	const room = createRoom();

	render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
	await openAdvancedSettings();

	const toggle = await findHideSysMesToggle();
	expect(toggle).not.toBeChecked();

	await userEvent.click(toggle);
	expect(toggle).toBeChecked();

	await clickSave();
	await waitFor(() => expect(saveFn).toHaveBeenCalled());

	expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ systemMessages: [] }));
});

it('should send updated systemMessages when only the multi-select is changed', async () => {
	const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
	const room = createRoom(['ru']);

	render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
	await openAdvancedSettings();

	const toggle = await findHideSysMesToggle();
	expect(toggle).toBeChecked();

	await removeSystemMessageChip('Message_HideType_ru');
	await selectSystemMessageOption('Message_HideType_au');

	await clickSave();
	await waitFor(() => expect(saveFn).toHaveBeenCalled());

	expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ systemMessages: expect.arrayContaining(['au']) }));
});

it('should NOT send systemMessages when something else changed', async () => {
	const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
	const room = createRoom(['au']);

	render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });

	await userEvent.type(await screen.findByRole('textbox', { name: 'Topic' }), 'new topic');

	await clickSave();
	await waitFor(() => expect(saveFn).toHaveBeenCalled());

	expect(saveFn.mock.calls[0][0]).not.toHaveProperty('systemMessages');
});

describe("who sees members' XMPP addresses (fmn-spiral-6 managed-rooms R4)", () => {
	const hostedRoom = (whois?: 'anyone' | 'moderators') =>
		createFakeRoom<IRoomWithRetentionPolicy>({
			t: 'p',
			name: 'team',
			xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'team@conference.rc.tld', ...(whois && { whois }) },
		});

	it('offers the choice on a room this server hosts over XMPP, and saves it as the room whois', async () => {
		const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
		const room = hostedRoom();

		render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
		await openAdvancedSettings();

		const toggle = await screen.findByLabelText(/Show members' addresses to moderators only/i);
		expect(toggle).not.toBeChecked();
		expect(toggle).toHaveAccessibleDescription('XMPP_Whois_Moderators_Only_Hint');

		await userEvent.click(toggle);
		await clickSave();
		await waitFor(() => expect(saveFn).toHaveBeenCalled());

		expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ xmppWhois: 'moderators' }));
	});

	it('shows the room choice and saves anyone when turned off', async () => {
		const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
		const room = hostedRoom('moderators');

		render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
		await openAdvancedSettings();

		const toggle = await screen.findByLabelText(/Show members' addresses to moderators only/i);
		expect(toggle).toBeChecked();

		await userEvent.click(toggle);
		await clickSave();
		await waitFor(() => expect(saveFn).toHaveBeenCalled());

		expect(saveFn.mock.calls[0][0]).toEqual(expect.objectContaining({ xmppWhois: 'anyone' }));
	});

	it('does not offer it on any other room, nor send it when something else changed', async () => {
		const saveFn = jest.fn((_data: Record<string, unknown>) => ({ rid: 'room-id', success: true }));
		const room = createRoom();

		render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });
		await openAdvancedSettings();

		expect(screen.queryByLabelText(/Show members' addresses to moderators only/i)).not.toBeInTheDocument();

		await userEvent.type(await screen.findByRole('textbox', { name: 'Topic' }), 'new topic');
		await clickSave();
		await waitFor(() => expect(saveFn).toHaveBeenCalled());

		expect(saveFn.mock.calls[0][0]).not.toHaveProperty('xmppWhois');
	});
});

describe('an ABAC-managed room', () => {
	it('keeps its topic, announcement and description read-only and says why, so typing there changes nothing', async () => {
		const saveFn = jest.fn();
		const room = createFakeRoom<IRoomWithRetentionPolicy>({
			t: 'p',
			name: 'secret',
			topic: 'Ops',
			abacAttributes: [{ key: 'Classification', values: ['SECRET'] }],
		});

		render(<EditRoomInfo room={room} onClickClose={noop} onClickBack={noop} />, { wrapper: buildAppRoot(saveFn, room) });

		for (const name of ['Topic', 'Announcement', 'Description']) {
			const field = await screen.findByRole('textbox', { name });
			expect(field).toHaveAttribute('readonly');
			expect(field).toBeEnabled();
			expect(field).toHaveAccessibleDescription('ABAC_Managed_Room_Field_Locked_Hint');
		}

		const topic = screen.getByRole('textbox', { name: 'Topic' });
		await userEvent.type(topic, 'changed');
		expect(topic).toHaveFocus();
		expect(topic).toHaveValue('Ops');
	});
});
