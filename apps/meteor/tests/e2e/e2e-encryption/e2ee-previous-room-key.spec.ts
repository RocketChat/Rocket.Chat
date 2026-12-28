import { faker } from '@faker-js/faker';

import { HomeChannel } from '../page-objects';
import { EncryptedRoomPage } from '../page-objects/encrypted-room';
import { deleteRoom } from '../utils';
import { preserveSettings } from '../utils/preserveSettings';
import { test, expect } from '../utils/test';
import type { E2EEUser } from './e2eeUser';
import {
	createE2EEUser,
	createEncryptedRoom,
	deleteE2EEUser,
	getStoredRoomKey,
	postAs,
	resetRoomKey,
	setStoredRoomKey,
	startE2EE,
} from './e2eeUser';

preserveSettings(['E2E_Enable', 'E2E_Allow_Unencrypted_Messages', 'E2E_Enabled_Default_DirectRooms', 'E2E_Enabled_Default_PrivateRooms']);

test.describe('E2EE member with the room key from before a reset', () => {
	const provideKeys = '**/api/v1/e2e.provideUsersSuggestedGroupKeys';
	let alice: E2EEUser;
	let bob: E2EEUser;
	let bobId: string;
	let rid: string;
	let name: string;
	let previousKey: string;
	let currentKeyId: string;

	test.beforeAll(async ({ api }) => {
		await api.post('/settings/E2E_Enable', { value: true });
		await api.post('/settings/E2E_Allow_Unencrypted_Messages', { value: false });
		await api.post('/settings/E2E_Enabled_Default_DirectRooms', { value: false });
		await api.post('/settings/E2E_Enabled_Default_PrivateRooms', { value: false });
	});

	// Alice reset the room key, and both left before Bob got the new one.
	test.beforeEach(async ({ api, browser }) => {
		test.setTimeout(120_000);
		[alice, bob] = await Promise.all([createE2EEUser(api, browser), createE2EEUser(api, browser)]);
		bobId = bob.state.data._id;
		const [{ page: alicePage }, { page: bobPage }] = await Promise.all([startE2EE(alice.context), startE2EE(bob.context)]);
		name = faker.string.uuid();
		const created = await createEncryptedRoom(alicePage, name);
		rid = created.rid;
		await postAs(alice, 'groups.invite', { roomId: rid, userId: bobId });
		await created.room.sendMessage('before the reset');

		await expect.poll(() => getStoredRoomKey(rid, bobId), { timeout: 30_000 }).toBeTruthy();
		previousKey = (await getStoredRoomKey(rid, bobId)) as string;
		await new HomeChannel(bobPage).gotoGroup(name);
		await expect(new EncryptedRoomPage(bobPage).lastMessage.body).toHaveText('before the reset');
		// The client writes its copy of the rooms to the browser one second after the last change, with no signal.
		await bobPage.waitForTimeout(1500);
		await bobPage.close();

		await alice.context.route(provideKeys, (route) => route.abort());
		currentKeyId = await resetRoomKey(alice, alicePage, rid);
		await alicePage.close();
		await alice.context.unroute(provideKeys);
	});

	test.afterEach(async ({ api }) => {
		await deleteRoom(api, rid);
		await Promise.all([deleteE2EEUser(alice), deleteE2EEUser(bob)]);
	});

	const openRoom = async (user: E2EEUser): Promise<EncryptedRoomPage> => {
		const page = await user.context.newPage();
		// The room can open on the screen that waits for the key, which has no message list.
		await page.goto(`/group/${name}`);
		return new EncryptedRoomPage(page);
	};

	test('keeps reading the messages from before the reset', async () => {
		await setStoredRoomKey(rid, bobId, previousKey);

		const room = await openRoom(bob);

		await expect(room.lastMessage.body).toHaveText('before the reset', { timeout: 15_000 });
	});

	test('gets the current key from another member', async () => {
		await setStoredRoomKey(rid, bobId, previousKey);

		await openRoom(alice);
		await openRoom(bob);

		// This problem is older than #44802. Whoever fixes it removes the `test.fail` mark.
		test.fail(true, 'A member with any room key, even a previous one, never waits for the current one');
		await expect.poll(() => getStoredRoomKey(rid, bobId), { timeout: 30_000 }).toContain(currentKeyId);
	});

	test('gets the current key when the previous one is offered before the client knows about the reset', async () => {
		await postAs(alice, 'e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys: { [rid]: [{ _id: bobId, key: previousKey }] } });

		// The list of subscriptions, with the offer, arrives before the list of rooms, with the ID of the new key.
		await bob.context.route('**/api/v1/method.call/rooms%3Aget', async (route) => {
			const response = await route.fetch();
			await route
				.request()
				.frame()
				.page()
				.waitForResponse(/e2e\.(accept|reject)SuggestedGroupKey/, { timeout: 5000 })
				.catch(() => undefined);
			await route.fulfill({ response });
		});
		await openRoom(bob);
		await openRoom(alice);

		await expect.poll(() => getStoredRoomKey(rid, bobId), { timeout: 30_000 }).toContain(currentKeyId);
	});
});
