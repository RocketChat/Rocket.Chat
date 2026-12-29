import type { SDK } from '../types/SDK.js';
import type { E2EDependencies } from './dependencies.js';
import { E2ESession } from './session.js';

export type E2EEOptions = Omit<E2EDependencies, 'rest' | 'supportsRoomType'> & Partial<Pick<E2EDependencies, 'supportsRoomType'>>;

/**
 * End-to-end encryption for the account of an SDK. Call `startClient` with the user's ID after each login, and again when
 * the state is `ERROR`. A logout or a switch of accounts stops the session and removes the keys from the storage, but not
 * the rooms and last messages in `records`: clear those too. `closeClient` ends the session and keeps the keys.
 *
 * @example
 * ```ts
 * const records = new E2EMemoryRecords();
 * const e2ee = createE2EE(sdk, { storage, records, describeFailure: () => 'Unable to decrypt' });
 * e2ee.on('ENTER_PASSWORD', askForPassword); // then e2ee.unlock(password)
 * await e2ee.startClient(userId);
 * ```
 */
export const createE2EE = (sdk: Pick<SDK, 'rest' | 'account'>, options: E2EEOptions): E2ESession => {
	const session = new E2ESession({
		supportsRoomType: (type) => type === 'd' || type === 'p',
		...options,
		rest: sdk.rest,
	});

	sdk.account.on('uid', (uid) => {
		// A login before `startClient` must not touch the keys. A switch of accounts has no logout.
		if (uid !== undefined && (!session.activeUserId || uid === session.activeUserId)) {
			return;
		}
		session.stopClient().catch((error) => options.createLogger?.('E2E').span('logout').error('Could not remove the keys', error));
	});

	return session;
};
