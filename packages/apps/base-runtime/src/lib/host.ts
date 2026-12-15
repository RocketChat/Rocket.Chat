import type { hostContract } from '@rocket.chat/apps/protocol/dist/contracts/hostContract';
import { createClient } from '@rocket.chat/apps/protocol/dist/rpc/client';
import type { Client } from '@rocket.chat/apps/protocol/dist/rpc/client';

import * as Messenger from './messenger';

/** The calls that the subprocess makes to the host, typed by the contract. */
export type HostClient = Client<typeof hostContract>;

/** Build the client on the send functions of the messenger, or on a recording sender in a test. */
export function createHostClient(
	send: typeof Messenger.sendRequest,
	notify: typeof Messenger.sendNotification = Messenger.sendNotification,
): HostClient {
	return createClient<typeof hostContract>({
		request: (message) => send(message),
		notify: (message) => notify(message),
	});
}
