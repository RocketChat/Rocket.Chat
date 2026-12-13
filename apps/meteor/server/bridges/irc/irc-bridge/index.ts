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

const isRecentPing = (lastPing: { value: Date } | null): lastPing is { value: Date } =>
	Boolean(lastPing && Math.abs(moment(lastPing.value).diff(Date.now())) < 1000 * 30);

const isDuplicateKeyError = (err: unknown): boolean => typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;

const createPingUpdater = (isRemoved: () => boolean) => {
	const pending = new Set<Promise<void>>();

	const throttled = withThrottling({ wait: 10_000 })(() => {
		if (isRemoved() || pending.size > 0) {
			return;
		}

		const update = (async () => {
			try {
				const updatedValue = await updateAuditedBySystem({
					reason: 'updateLastPing',
				})(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(), { upsert: true });
				if (!isRemoved() && (updatedValue.modifiedCount || updatedValue.upsertedCount)) {
					void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
				}
			} catch (err) {
				logger.error({ msg: 'Failed to update IRC_Bridge_Last_Ping', err });
			}
		})();

		pending.add(update);
		void update.finally(() => {
			pending.delete(update);
		});
	});

	return Object.assign(throttled, {
		waitForPending: async () => {
			while (pending.size > 0) {
				await Promise.all([...pending]);
			}
		},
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

	initWaitTimer: ReturnType<typeof setTimeout> | undefined;

	initWaitResolve: (() => void) | undefined;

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
		this.initWaitTimer = undefined;
		this.initWaitResolve = undefined;
		this.updateLastPing = createPingUpdater(() => this.removed);
	}

	private async tryClaimReset(resetTime: Date): Promise<'claimed' | 'rejected'> {
		const [currentReset, currentClaim] = await Promise.all([
			Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Time'),
			Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Claimed'),
		]);
		if (this.removed || !this.server) {
			return 'rejected';
		}
		if (currentReset?.value && currentReset.value > resetTime) {
			return 'rejected';
		}
		if (currentClaim?.value && currentClaim.value >= resetTime) {
			return 'rejected';
		}

		try {
			const claim = await Settings.updateOne(
				{
					_id: 'IRC_Bridge_Reset_Claimed',
					blocked: { $ne: true },
					$or: [{ value: { $exists: false } }, { value: { $lt: resetTime } }],
				},
				{ $set: { value: resetTime } },
				{ upsert: true },
			);
			return claim.modifiedCount || claim.upsertedCount ? 'claimed' : 'rejected';
		} catch (err) {
			if (isDuplicateKeyError(err)) {
				return 'rejected';
			}
			throw err;
		}
	}

	private async waitForResetAdmission(resetTime: Date, requireAck: boolean): Promise<boolean> {
		const deadline = Date.now() + RESET_CHECK_INTERVAL_MS * 3;

		while (!this.removed && this.server) {
			try {
				if (requireAck) {
					const [ack, currentReset] = await Promise.all([
						Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Ack'),
						Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Time'),
					]);
					if (this.removed || !this.server) {
						return false;
					}
					if (currentReset?.value && currentReset.value > resetTime) {
						return false;
					}
					if (ack?.value && ack.value >= resetTime) {
						return (await this.tryClaimReset(resetTime)) === 'claimed';
					}
				} else {
					return (await this.tryClaimReset(resetTime)) === 'claimed';
				}
			} catch (err) {
				this.logQueue(err);
			}

			const remaining = deadline - Date.now();
			if (remaining <= 0) {
				return false;
			}

			await new Promise<void>((resolve) => {
				this.initWaitResolve = resolve;
				this.initWaitTimer = setTimeout(
					() => {
						this.initWaitTimer = undefined;
						this.initWaitResolve = undefined;
						resolve();
					},
					Math.min(250, remaining),
				);
			});
		}

		return false;
	}

	private async acknowledgeReset(resetTime: Date): Promise<void> {
		const maxAttempts = 5;
		for (let attempt = 1; attempt <= maxAttempts; attempt++) {
			if (!this.removed) {
				return;
			}
			try {
				await Settings.updateValueById('IRC_Bridge_Reset_Ack', resetTime, { upsert: true });
				return;
			} catch (err) {
				if (isDuplicateKeyError(err)) {
					return;
				}
				this.logQueue(err);
				if (attempt < maxAttempts) {
					await new Promise((resolve) => setTimeout(resolve, 200));
				}
			}
		}
	}

	async init(options?: { resetTime?: Date }) {
		this.initTime = new Date();
		this.removed = false;
		this.loggedInUsers = [];
		this.lastResetCheck = 0;
		clearTimeout(this.queueTimer);
		this.queueTimer = undefined;
		clearTimeout(this.initWaitTimer);
		this.initWaitTimer = undefined;
		this.initWaitResolve?.();
		this.initWaitResolve = undefined;
		this.updateLastPing.cancel();

		let lastPing: { value: Date } | null;
		let currentReset: { value: Date } | null = null;
		try {
			lastPing = await Settings.findOneById<{ value: Date }>('IRC_Bridge_Last_Ping');
			if (!options?.resetTime && lastPing?.value?.getTime() === 0) {
				currentReset = await Settings.findOneById<{ value: Date }>('IRC_Bridge_Reset_Time');
			}
		} catch (err) {
			this.logQueue(err);
			this.remove();
			return;
		}
		if (this.removed || !this.server) {
			return;
		}

		const resetTime =
			options?.resetTime ??
			(currentReset?.value && Math.abs(moment(currentReset.value).diff(Date.now())) < 1000 * 30 ? currentReset.value : undefined);

		let admitted = true;
		if (isRecentPing(lastPing)) {
			admitted = options?.resetTime ? await this.waitForResetAdmission(options.resetTime, true) : false;
		} else if (resetTime) {
			admitted = await this.waitForResetAdmission(resetTime, false);
		}

		if (this.removed || !this.server) {
			return;
		}
		if (!admitted) {
			this.log('Not trying to connect.');
			this.remove();
			return;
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
		clearTimeout(this.initWaitTimer);
		this.initWaitTimer = undefined;
		this.initWaitResolve?.();
		this.initWaitResolve = undefined;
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
					await this.waitForPendingUpdates();
					await this.acknowledgeReset(lastResetTime.value);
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
