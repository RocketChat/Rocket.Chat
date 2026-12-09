import { EventEmitter } from 'node:events';
import net from 'node:net';

import { Logger } from '@rocket.chat/logger';

import type { LocalCommand, LocalCommands } from './localCommandHandlers';
import localHandlers from './localCommandHandlers';
import parseMessage from './parseMessage';
import type { PeerCommand } from './peerCommandHandlers';
import peerHandlers from './peerCommandHandlers';

const logger = new Logger('IRC Server');

type Config = {
	server: { host: string; port: number; name: string; description: string };
	passwords: { local: string };
};
const peerCommandHandlers: Record<string, (this: RFC2813, message: ReturnType<typeof parseMessage>) => PeerCommand | void> = peerHandlers;

class RFC2813 extends EventEmitter<{
	registered: [];
	peerCommand: [command: PeerCommand];
	onReceiveFromLocal: LocalCommand;
}> {
	registerSteps: string[] = [];

	isRegistered = false;

	serverPrefix: string | null | undefined = null;

	private receiveBuffer = '';

	private socket?: net.Socket;

	constructor(readonly config: Config) {
		super();
	}

	/**
	 * Setup socket
	 */
	setupSocket() {
		// Setup socket
		this.socket = new net.Socket();
		this.socket.setNoDelay();
		this.socket.setEncoding('utf-8');
		this.socket.setKeepAlive(true);
		this.socket.setTimeout(90000);

		this.socket.on('data', this.onReceiveFromPeer.bind(this));

		this.socket.on('connect', this.onConnect.bind(this));
		this.socket.on('error', (err) => logger.error({ msg: 'Socket error', err }));
		this.socket.on('timeout', () => this.log({ msg: 'Timeout' }));
		this.socket.on('close', () => this.log({ msg: 'Connection Closed' }));
		// Setup local
		this.on('onReceiveFromLocal', this.onReceiveFromLocal.bind(this));
		return this.socket;
	}

	/**
	 * Log helper
	 */
	log(message: string | Record<string, unknown>) {
		// TODO logger: debug?
		if (typeof message === 'string') {
			logger.info({ msg: message });
			return;
		}

		logger.info(message);
	}

	/**
	 * Connect
	 */
	register() {
		this.log({
			msg: 'Connecting to IRC server',
			host: this.config.server.host,
			port: this.config.server.port,
		});

		const socket = this.socket ?? this.setupSocket();
		socket.connect(this.config.server.port, this.config.server.host);
	}

	/**
	 * Disconnect
	 */
	disconnect() {
		this.log('Disconnecting from server.');

		if (this.socket) {
			this.socket.destroy();
			this.socket = undefined;
		}
		this.isRegistered = false;
		this.registerSteps = [];
	}

	/**
	 * Setup the server connection
	 */
	onConnect() {
		this.log('Connected! Registering as server...');

		this.write({
			command: 'PASS',
			parameters: [this.config.passwords.local, '0210', 'ngircd'],
		});

		this.write({
			command: 'SERVER',
			parameters: [this.config.server.name],
			trailer: this.config.server.description,
		});
	}

	/**
	 * Sends a command message through the socket
	 */
	write(command: { command: string; prefix?: string; parameters?: (string | number | undefined)[]; trailer?: string }) {
		let buffer = command.prefix ? `:${command.prefix} ` : '';
		buffer += command.command;

		if (command.parameters && command.parameters.length > 0) {
			buffer += ` ${command.parameters.join(' ')}`;
		}

		if (command.trailer) {
			buffer += ` :${command.trailer}`;
		}

		this.log({ msg: 'Sending Command', buffer });

		if (!this.socket) throw new Error('IRC socket is not connected');
		return this.socket.write(`${buffer}\r\n`);
	}

	/**
	 *
	 *
	 * Peer message handling
	 *
	 *
	 */
	onReceiveFromPeer(chunk: string) {
		this.receiveBuffer += chunk;
		const lines = this.receiveBuffer.split(/\r\n|\r|\n|\u0007/); // oxlint-disable-line no-control-regex

		// If the buffer does not end with \r\n, more chunks are coming
		if (lines.pop()) {
			return;
		}

		// Reset the buffer
		this.receiveBuffer = '';

		lines.forEach((line) => {
			if (line.length && !line.startsWith('a')) {
				const parsedMessage = parseMessage(line);

				if (Object.hasOwn(peerCommandHandlers, parsedMessage.command)) {
					this.log({ msg: 'Handling peer message', line });

					const command = peerCommandHandlers[parsedMessage.command].call(this, parsedMessage);

					if (command) {
						this.log({ msg: 'Emitting peer command to local', command });
						this.emit('peerCommand', command);
					}
				} else {
					this.log({ msg: 'Unhandled peer message', parsedMessage });
				}
			}
		});
	}

	/**
	 *
	 *
	 * Local message handling
	 *
	 *
	 */
	onReceiveFromLocal<K extends keyof LocalCommands>(command: K, parameters: LocalCommands[K]) {
		if (Object.hasOwn(localHandlers, command)) {
			this.log({ msg: 'Handling local command', command });

			localHandlers[command].call(this, parameters, this);
		} else {
			this.log({ msg: 'Unhandled local command', command });
		}
	}
}

export default RFC2813;
