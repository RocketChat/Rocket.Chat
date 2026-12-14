import { portNumber } from './meteorCompat/portNumber';
import { isWindowsNamedPipe } from './meteorCompat/windowsNamedPipe';

const SOCKET_SETTINGS = ['UNIX_SOCKET_PATH', 'UNIX_SOCKET_PERMISSIONS', 'UNIX_SOCKET_GROUP'] as const;

export type SocketSettings = Partial<Record<(typeof SOCKET_SETTINGS)[number], string>>;

const meteorMainRefusesPort = (port: string | undefined): boolean => !!port && Number.isNaN(portNumber(port)) && !isWindowsNamedPipe(port);

/**
 * Takes the unix socket settings out of `env` and hands them to the server alone, so that Meteor's `main`, which still
 * starts the server until Meteor's boot is gone, neither repeats the socket file steps nor removes the file on
 * `SIGHUP`. A `PORT` that Meteor's `main` would now refuse is taken out too, since a socket path makes it unused.
 */
export const takeSocketSettingsFromMeteorMain = (env: NodeJS.ProcessEnv): SocketSettings => {
	if (!env.UNIX_SOCKET_PATH) {
		return {};
	}

	const settings: SocketSettings = {};
	for (const name of SOCKET_SETTINGS) {
		settings[name] = env[name];
		delete env[name];
	}

	if (meteorMainRefusesPort(env.PORT)) {
		delete env.PORT;
	}
	return settings;
};
