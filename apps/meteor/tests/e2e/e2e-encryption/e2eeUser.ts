import type { Browser, BrowserContext, Page } from '@playwright/test';
import type { IRoom, ISubscription } from '@rocket.chat/core-typings';
import { MongoClient } from 'mongodb';

import { URL_MONGODB } from '../config/constants';
import type { IUserState } from '../fixtures/userStates';
import { HomeChannel } from '../page-objects';
import { EncryptedRoomPage } from '../page-objects/encrypted-room';
import type { BaseTest } from '../utils/test';
import { expect } from '../utils/test';
import type { ITestUser } from '../utils/user-helpers';
import { createTestUser, loginTestUser } from '../utils/user-helpers';
import { setupE2EEPassword } from './setupE2EEPassword';

export type E2EEUser = { user: ITestUser; state: IUserState; context: BrowserContext };

/** A user that never had encryption keys, logged in on a browser of their own. */
export const createE2EEUser = async (api: BaseTest['api'], browser: Browser): Promise<E2EEUser> => {
	const user = await createTestUser(api);
	const state = await loginTestUser(api, user);
	return { user, state, context: await browser.newContext({ storageState: state.state }) };
};

export const deleteE2EEUser = async ({ user, context }: E2EEUser): Promise<void> => {
	await context.close();
	await user.delete();
};

/** Opens the app for the first time, which creates the keys, and saves the generated password. */
export const startE2EE = async (context: BrowserContext): Promise<{ page: Page; password: string }> => {
	const page = await context.newPage();
	await new HomeChannel(page).goto();
	return { page, password: await setupE2EEPassword(page) };
};

/** Creates an encrypted room and waits until its creator can encrypt messages. */
export const createEncryptedRoom = async (page: Page, name: string): Promise<{ room: EncryptedRoomPage; rid: string }> => {
	// Nothing on the screen tells that the room has its key.
	const keyStored = page.waitForResponse((response) => response.url().endsWith('/api/v1/e2e.updateGroupKey') && response.ok());
	await new HomeChannel(page).navbar.createEncryptedChannel(name);
	await page.waitForURL(`**/group/${name}`);
	const { rid } = (await keyStored).request().postDataJSON();
	const room = new EncryptedRoomPage(page);
	await expect(room.composer.inputMessage).toBeEnabled();
	return { room, rid };
};

const withDatabase = async <T>(run: (db: ReturnType<MongoClient['db']>) => Promise<T>): Promise<T> => {
	const connection = await MongoClient.connect(URL_MONGODB);
	try {
		return await run(connection.db());
	} finally {
		await connection.close();
	}
};

/** Calls an endpoint as the user, with or without a page open. */
export const postAs = async ({ context, state: { data } }: E2EEUser, endpoint: string, body: Record<string, unknown>): Promise<void> => {
	const response = await context.request.post(`/api/v1/${endpoint}`, {
		headers: { 'X-Auth-Token': data.loginToken, 'X-User-Id': data._id },
		data: body,
	});
	expect(response.status(), await response.text()).toBe(200);
};

/** Gives the room a new key, as the reset in the room header does, and returns its ID. */
export const resetRoomKey = async (user: E2EEUser, page: Page, rid: string): Promise<string> => {
	const keys = await page.evaluate(async (rid) => {
		const room = await window.__rocketChatE2E?.getInstanceByRoomId(rid);
		return room?.resetRoomKey();
	}, rid);
	if (!keys) {
		throw new Error('The client did not create a new room key');
	}
	await postAs(user, 'e2e.resetRoomKey', { rid, ...keys });
	return keys.e2eKeyId;
};

export const getStoredRoomKey = (rid: string, uid: string): Promise<string | undefined> =>
	withDatabase(async (db) => (await db.collection<ISubscription>('rocketchat_subscription').findOne({ rid, 'u._id': uid }))?.E2EKey);

/** Leaves a member with the given room key and out of the queue, as versions that took any key after a reset did. */
export const setStoredRoomKey = (rid: string, uid: string, E2EKey: string): Promise<unknown> =>
	withDatabase(async (db) => {
		await db
			.collection<ISubscription>('rocketchat_subscription')
			.updateOne({ rid, 'u._id': uid }, { $set: { E2EKey }, $unset: { E2ESuggestedKey: 1 } });
		await db.collection<IRoom>('rocketchat_room').updateOne({ _id: rid }, { $unset: { usersWaitingForE2EKeys: 1 } });
	});
