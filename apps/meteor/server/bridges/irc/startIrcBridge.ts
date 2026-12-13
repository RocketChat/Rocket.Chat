import Bridge from './irc-bridge';
import { settings } from '../../settings/cached';

let current: Bridge | undefined;
let starting: Promise<void> = Promise.resolve();

const detachCurrent = (): Bridge | undefined => {
	const previous = current;
	current = undefined;
	if (!previous) {
		return undefined;
	}

	previous.stop?.();
	previous.remove?.();
	return previous;
};

export async function stopIrcBridge(): Promise<void> {
	const previous = detachCurrent();
	await previous?.waitForPendingUpdates?.();
}

export function startIrcBridge(): Promise<void> {
	const previous = detachCurrent();

	const run = starting
		.catch(() => undefined)
		.then(async () => {
			await previous?.waitForPendingUpdates?.();
			await stopIrcBridge();

			const config = {
				server: {
					protocol: settings.get<'RFC2813'>('IRC_Protocol'),
					host: settings.get<string>('IRC_Host'),
					port: settings.get<number>('IRC_Port'),
					name: settings.get<string>('IRC_Name'),
					description: settings.get<string>('IRC_Description'),
				},
				passwords: {
					local: settings.get<string>('IRC_Local_Password'),
					peer: settings.get<string>('IRC_Peer_Password'),
				},
			};

			const bridge = new Bridge(config);
			current = bridge;
			await bridge.init();
		});

	starting = run;
	return run;
}
