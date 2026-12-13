import Bridge from './irc-bridge';
import { settings } from '../../settings/cached';

let current: Bridge | undefined;
let starting: Promise<void> = Promise.resolve();
let startGeneration = 0;
let latestResetTime: number | undefined;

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

const cleanupCurrent = async (): Promise<boolean> => {
	const previous = detachCurrent();
	await previous?.waitForPendingUpdates?.();
	return Boolean(previous);
};

export async function stopIrcBridge(): Promise<boolean> {
	startGeneration += 1;
	return cleanupCurrent();
}

export function startIrcBridge(options?: { resetTime?: Date }): Promise<void> {
	if (options?.resetTime) {
		const resetTimestamp = options.resetTime.getTime();
		if (latestResetTime !== undefined && resetTimestamp < latestResetTime) {
			return Promise.resolve();
		}
		latestResetTime = resetTimestamp;
	}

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
			if (current === bridge && bridge.removed) {
				current = undefined;
			}
		});

	starting = run;
	return run;
}
