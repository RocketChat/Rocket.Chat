import Bridge from './irc-bridge';
import { settings } from '../../settings/cached';

let current: Bridge | undefined;

export async function startIrcBridge(): Promise<void> {
	current?.stop?.();
	current?.remove?.();
	current = undefined;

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
}
