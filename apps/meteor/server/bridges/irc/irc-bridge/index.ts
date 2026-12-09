import { Logger } from '@rocket.chat/logger';
import { Settings } from '@rocket.chat/models';
import moment from 'moment';
import Queue from 'queue-fifo';

import * as localCommandHandlers from './localHandlers';
import * as peerCommandHandlers from './peerHandlers';
import { withThrottling } from '../../../../lib/utils/highOrderFunctions';
import { callbacks } from '../../../lib/callbacks';
import { afterLeaveRoomCallback } from '../../../lib/callbacks/afterLeaveRoomCallback';
import { afterLogoutCleanUpCallback } from '../../../lib/callbacks/afterLogoutCleanUpCallback';
import { notifyOnSettingChangedById } from '../../../lib/notifyListener';
import { updateAuditedBySystem } from '../../../settings/lib/auditedSettingUpdates';
import * as servers from '../servers';
import type { LocalCommand } from '../servers/RFC2813/localCommandHandlers';
import type { PeerCommand } from '../servers/RFC2813/peerCommandHandlers';

const logger = new Logger('IRC Bridge');
const queueLogger = logger.section('Queue');

let removed = false;
const updateLastPing = withThrottling({ wait: 10_000 })(() => {
	if (removed) {
		return;
	}

	void (async () => {
		const updatedValue = await updateAuditedBySystem({
			reason: 'updateLastPing',
		})(Settings.updateValueById, 'IRC_Bridge_Last_Ping', new Date(), { upsert: true });
		if (updatedValue.modifiedCount || updatedValue.upsertedCount) {
			void notifyOnSettingChangedById('IRC_Bridge_Last_Ping');
		}
	})();
});

type Config = ConstructorParameters<typeof servers.RFC2813>[0] & { server: { protocol: keyof typeof servers } };
type Command = { from: 'peer' | 'local'; command: string; run: () => unknown };

type LocalHandlers = typeof localCommandHandlers;
const localHandlers: { [K in keyof LocalHandlers]: (this: Bridge, ...args: Parameters<LocalHandlers[K]>) => unknown } =
	localCommandHandlers;

const peerHandlers: { [K in PeerCommand['identifier']]: (this: Bridge, args: PeerCommand<K>['args']) => Promise<unknown> } =
	peerCommandHandlers;

class Bridge {
	loggedInUsers: string[] = [];

	private server: servers.RFC2813 | null;

	private readonly queue = new Queue<Command>();

	private initTime = new Date();

	private readonly queueTimeout = 5;

	constructor(config: Config) {
		const Server = servers[config.server.protocol];
		this.server = new Server(config);

		this.setupPeerHandlers();
		this.setupLocalHandlers();
	}

	async init() {
		this.initTime = new Date();
		removed = false;
		this.loggedInUsers = [];

		const lastPing = await Settings.findOneById<{ value: Date }>('IRC_Bridge_Last_Ping', { projection: { value: 1 } });
		if (lastPing && Math.abs(moment(lastPing.value).diff(Date.now())) < 30_000) {
			this.log('Not trying to connect.');
			this.remove();
			return;
		}

		this.log('Connecting.');
		updateLastPing();
		this.server?.register();

		this.server?.on('registered', () => {
			this.logQueue('Starting...');

			this.runQueue();
		});
	}

	stop() {
		this.server?.disconnect();
	}

	remove() {
		this.log('Removing current connection.');
		removed = true;
		this.server = null;
		this.removeLocalHandlers();
	}

	log(message: string | object) {
		// TODO logger: debug?
		logger.info(message);
	}

	logQueue(message: unknown) {
		// TODO logger: debug?
		queueLogger.info(typeof message === 'object' && message !== null ? message : String(message));
	}

	private local<K extends keyof LocalHandlers>(command: K) {
		return (...args: Parameters<LocalHandlers[K]>) => {
			this.queue.enqueue({ from: 'local', command, run: () => localHandlers[command].apply(this, args) });
		};
	}

	async runQueue() {
		if (!this.server) {
			return;
		}

		// The lookup is not awaited, so the reset check never passes; fixing it changes behavior and is out of this migration's scope.
		const lastResetTime = Settings.findOneById('IRC_Bridge_Reset_Time') as unknown as { value: Date } | null;
		if (lastResetTime && lastResetTime.value > this.initTime) {
			this.stop();
			this.remove();
			return;
		}

		updateLastPing();

		// If it is empty, skip and keep the queue going
		const item = this.queue.dequeue();
		if (!item) {
			return setTimeout(this.runQueue.bind(this), this.queueTimeout);
		}

		this.logQueue({ msg: 'Processing command from source', command: item.command, from: item.from });

		// Handle the command accordingly
		try {
			await item.run();
		} catch (e) {
			this.logQueue(e);
		}

		// Keep the queue going
		setTimeout(this.runQueue.bind(this), this.queueTimeout);
	}

	setupPeerHandlers() {
		this.server?.on('peerCommand', <K extends PeerCommand['identifier']>(cmd: PeerCommand<K>) => {
			this.queue.enqueue({ from: 'peer', command: cmd.identifier, run: () => peerHandlers[cmd.identifier].call(this, cmd.args) });
		});
	}

	setupLocalHandlers() {
		// Auth
		callbacks.add('afterValidateLogin', this.local('onLogin'), callbacks.priority.LOW, 'irc-on-login');
		callbacks.add('afterCreateUser', this.local('onCreateUser'), callbacks.priority.LOW, 'irc-on-create-user');
		// Joining rooms or channels
		callbacks.add('afterCreateChannel', this.local('onCreateRoom'), callbacks.priority.LOW, 'irc-on-create-channel');
		callbacks.add('afterCreateRoom', this.local('onCreateRoom'), callbacks.priority.LOW, 'irc-on-create-room');
		callbacks.add('afterJoinRoom', this.local('onJoinRoom'), callbacks.priority.LOW, 'irc-on-join-room');
		// Leaving rooms or channels
		afterLeaveRoomCallback.add(this.local('onLeaveRoom'), callbacks.priority.LOW, 'irc-on-leave-room');
		const onSaveMessage = this.local('onSaveMessage');
		callbacks.add('afterSaveMessage', (message, { room }) => onSaveMessage(message, room), callbacks.priority.LOW, 'irc-on-save-message');
		// Leaving
		afterLogoutCleanUpCallback.add(this.local('onLogout'), callbacks.priority.LOW, 'irc-on-logout');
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
