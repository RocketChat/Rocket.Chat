import Bridge from './irc-bridge';
import { settings } from '../../settings/cached';

let current: Bridge | undefined;
let starting: Promise<void> = Promise.resolve();
let startGeneration = 0;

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

const cleanupCurrent = async (): Promise<void> => {
	const previous = detachCurrent();
	await previous?.waitForPendingUpdates?.();
};

export async function stopIrcBridge(): Promise<void> {
	startGeneration += 1;
	await cleanupCurrent();
}

export function startIrcBridge(options?: { resetTime?: Date }): Promise<void> {
	const generation = ++startGeneration;
	const previous = detachCurrent();

	const run = starting
		.catch(() => undefined)
		.then(async () => {
			await previous?.waitForPendingUpdates?.();
			await cleanupCurrent();

			if (generation !== startGeneration) {
				return;
			}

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
			await bridge.init(options);
		});

	starting = run;
	return run;
}
