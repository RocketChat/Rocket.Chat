import { Logger } from '@rocket.chat/logger';
import { Settings } from '@rocket.chat/models';
import moment from 'moment';
import Queue from 'queue-fifo';

import * as localHandlerModules from './localHandlers';
import * as peerHandlerModules from './peerHandlers';
import { withThrottling } from '../../../../lib/utils/highOrderFunctions';
import { callbacks } from '../../../lib/callbacks';
import { afterLeaveRoomCallback } from '../../../lib/callbacks/afterLeaveRoomCallback';
import { afterLogoutCleanUpCallback } from '../../../lib/callbacks/afterLogoutCleanUpCallback';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { updateAuditedBySystem } from '../../../settings/lib/auditedSettingUpdates';
import * as servers from '../servers';
import type { LocalCommand } from '../servers/RFC2813/localCommandHandlers';

const logger = new Logger('IRC Bridge');
const queueLogger = logger.section('Queue');

const RESET_CHECK_INTERVAL_MS = 1000;

const createPingUpdater = (isRemoved: () => boolean) => {
	let pending: Promise<void> | undefined;

	const throttled = withThrottling({ wait: 10_000 })(() => {
		if (isRemoved()) {
			return;
		}

		pending = (async () => {
			try {
				const updatedValue = await updateAuditedBySystem({
					reason: 'updateLastPing',
				})(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(), { upsert: true });
				if (!isRemoved() && (updatedValue.modifiedCount || updatedValue.upsertedCount)) {
					void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
				}
			} catch (err) {
				logger.error({ msg: 'Failed to update IRC_Bridge_Last_Ping', err });
			} finally {
				pending = undefined;
			}
		})();
	});

	return Object.assign(throttled, {
		waitForPending: () => pending ?? Promise.resolve(),
	});
};

type Config = ConstructorParameters<typeof servers.RFC2813>[0] & { server: { protocol: keyof typeof servers } };
type Command = { from: 'peer' | 'local'; command: string; parameters: unknown[] };
type Handler = (this: Bridge, ...args: any[]) => unknown;

const localCommandHandlers: Partial<Record<string, Handler>> = localHandlerModules;
const peerCommandHandlers: Partial<Record<string, Handler>> = peerHandlerModules;

class Bridge {
	config: Config;

	loggedInUsers: string[];

	server: servers.RFC2813 | null;

	queue: Queue<Command>;

	queueTimeout: number;

	initTime!: Date;

	removed: boolean;

	lastResetCheck: number;

	queueTimer: ReturnType<typeof setTimeout> | undefined;

	updateLastPing: ReturnType<typeof createPingUpdater>;

	constructor(config: Config) {
		// General
		this.config = config;

		// Workaround for Rocket.Chat callbacks being called multiple times
		this.loggedInUsers = [];

		// Server
		const Server = servers[this.config.server.protocol];

		this.server = new Server(this.config);

		this.setupPeerHandlers();
		this.setupLocalHandlers();

		// Command queue
		this.queue = new Queue();
		this.queueTimeout = 5;
		this.removed = false;
		this.lastResetCheck = 0;
		this.queueTimer = undefined;
		this.updateLastPing = createPingUpdater(() => this.removed);
	}

	async init() {
		this.initTime = new Date();
		this.removed = false;
		this.loggedInUsers = [];
		this.lastResetCheck = 0;
		clearTimeout(this.queueTimer);
		this.queueTimer = undefined;

		const lastPing = await Settings.findOneById<{ value: Date }>('IRC_Bridge_Last_Ping');
		if (this.removed || !this.server) {
			return;
		}
		if (lastPing) {
			if (Math.abs(moment(lastPing.value).diff(Date.now())) < 1000 * 30) {
				this.log('Not trying to connect.');
				this.remove();
				return;
			}
		}

		this.log('Connecting.');
		this.updateLastPing();
		this.server.register();

		this.server.on('registered', () => {
			this.logQueue('Starting...');

			this.runQueue();
		});
	}

	stop() {
		this.server?.disconnect();
	}

	remove() {
		if (this.removed) {
			return;
		}

		this.log('Removing current connection.');
		this.removed = true;
		clearTimeout(this.queueTimer);
		this.queueTimer = undefined;
		this.updateLastPing.cancel();
		this.server = null;
		this.removeLocalHandlers();
	}

	waitForPendingUpdates() {
		return this.updateLastPing.waitForPending();
	}

	/**
	 * Log helper
	 */
	log(message: string | object) {
		// TODO logger: debug?
		logger.info(message);
	}

	logQueue(message: unknown) {
		// TODO logger: debug?
		queueLogger.info(typeof message === 'object' && message !== null ? message : String(message));
	}

	/**
	 *
	 *
	 * Queue
	 *
	 *
	 */
	onMessageReceived(from: Command['from'], command: string, ...parameters: unknown[]) {
		this.queue.enqueue({ from, command, parameters });
	}

	async runQueue() {
		if (!this.server || this.removed) {
			return;
		}

		const now = Date.now();
		if (now - this.lastResetCheck >= RESET_CHECK_INTERVAL_MS) {
			this.lastResetCheck = now;
			try {
				const lastResetTime = await Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Time');
				if (!this.server || this.removed) {
					return;
				}
				if (lastResetTime?.value && lastResetTime.value > this.initTime) {
					this.stop();
					this.remove();
					return;
				}
			} catch (err) {
				this.logQueue(err);
			}
		}

		if (!this.server || this.removed) {
			return;
		}

		this.updateLastPing();

		// If it is empty, skip and keep the queue going
		const item = this.queue.dequeue();
		if (!item) {
			this.queueTimer = setTimeout(this.runQueue.bind(this), this.queueTimeout);
			return;
		}

		this.logQueue({ msg: 'Processing command from source', command: item.command, from: item.from });

		// Handle the command accordingly
		try {
			// Handle the command accordingly
			switch (item.from) {
				case 'local': {
					const handler = localCommandHandlers[item.command];
					if (!handler) {
						throw new Error(`Could not find handler for local:${item.command}`);
					}

					await handler.apply(this, item.parameters);
					break;
				}
				case 'peer': {
					const handler = peerCommandHandlers[item.command];
					if (!handler) {
						throw new Error(`Could not find handler for peer:${item.command}`);
					}

					await handler.apply(this, item.parameters);
					break;
				}
			}
		} catch (e) {
			this.logQueue(e);
		}

		// Keep the queue going
		if (!this.removed) {
			this.queueTimer = setTimeout(this.runQueue.bind(this), this.queueTimeout);
		}
	}

	/**
	 *
	 *
	 * Peer
	 *
	 *
	 */
	setupPeerHandlers() {
		this.server?.on('peerCommand', (cmd) => {
			this.onMessageReceived('peer', cmd.identifier, cmd.args);
		});
	}

	/**
	 *
	 *
	 * Local
	 *
	 *
	 */
	setupLocalHandlers() {
		// Auth
		callbacks.add('afterValidateLogin', this.onMessageReceived.bind(this, 'local', 'onLogin'), callbacks.priority.LOW, 'irc-on-login');
		callbacks.add(
			'afterCreateUser',
			this.onMessageReceived.bind(this, 'local', 'onCreateUser'),
			callbacks.priority.LOW,
			'irc-on-create-user',
		);
		// Joining rooms or channels
		callbacks.add(
			'afterCreateChannel',
			this.onMessageReceived.bind(this, 'local', 'onCreateRoom'),
			callbacks.priority.LOW,
			'irc-on-create-channel',
		);
		callbacks.add(
			'afterCreateRoom',
			this.onMessageReceived.bind(this, 'local', 'onCreateRoom'),
			callbacks.priority.LOW,
			'irc-on-create-room',
		);
		callbacks.add('afterJoinRoom', this.onMessageReceived.bind(this, 'local', 'onJoinRoom'), callbacks.priority.LOW, 'irc-on-join-room');
		// Leaving rooms or channels
		afterLeaveRoomCallback.add(this.onMessageReceived.bind(this, 'local', 'onLeaveRoom'), callbacks.priority.LOW, 'irc-on-leave-room');
		// Chatting
		callbacks.add(
			'afterSaveMessage',
			(message, { room }) => this.onMessageReceived('local', 'onSaveMessage', message, room),
			callbacks.priority.LOW,
			'irc-on-save-message',
		);
		// Leaving
		afterLogoutCleanUpCallback.add(this.onMessageReceived.bind(this, 'local', 'onLogout'), callbacks.priority.LOW, 'irc-on-logout');
	}

	removeLocalHandlers() {
		callbacks.remove('afterValidateLogin', 'irc-on-login');
		callbacks.remove('afterCreateUser', 'irc-on-create-user');
		callbacks.remove('afterCreateChannel', 'irc-on-create-channel');
		callbacks.remove('afterCreateRoom', 'irc-on-create-room');
		callbacks.remove('afterJoinRoom', 'irc-on-join-room');
		afterLeaveRoomCallback.remove('irc-on-leave-room');
		callbacks.remove('afterSaveMessage', 'irc-on-save-message');
		afterLogoutCleanUpCallback.remove('irc-on-logout');
	}

	sendCommand(...command: LocalCommand) {
		this.server?.emit('onReceiveFromLocal', ...command);
	}
}

export default Bridge;
