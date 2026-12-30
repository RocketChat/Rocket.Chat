import { RestClient } from '@rocket.chat/api-client';

import { baseURI } from '../lib/baseURI';

const MIN_DELAY = 1000;
const MAX_DELAY = 60_000;

const wait = (delay: number) =>
	new Promise<void>((resolve) => {
		const done = () => {
			clearTimeout(timer);
			window.removeEventListener('online', done);
			resolve();
		};
		const timer = setTimeout(done, delay);
		window.addEventListener('online', done);
	});

/** Ends a login the socket could not end, trying again while the page is open. The token is never stored. */
export const revokeLoginToken = async (userId: string, token: string): Promise<void> => {
	// The app's client would read a refusal as the end of whichever session is current by then.
	const client = new RestClient({ baseUrl: baseURI.replace(/\/$/, ''), credentials: { 'X-User-Id': userId, 'X-Auth-Token': token } });
	for (let delay = MIN_DELAY; ; delay = Math.min(delay * 2, MAX_DELAY)) {
		try {
			await client.send('/v1/logout', 'POST', { keepalive: true });
			return;
		} catch (error) {
			if (error instanceof Response && error.status < 500 && error.status !== 429) return;
			await wait(delay);
		}
	}
};
