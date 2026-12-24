import type { IE2EEMessage, IMessage, IRoom, IUser, IUploadWithUser, Serialized, IE2EEPinnedMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage, isEncryptedMessageContent } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { isTruthy } from '@rocket.chat/tools';
import { imperativeModal } from '@rocket.chat/ui-client';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import sampleSize from 'lodash/sampleSize';

import { createQuoteAttachment } from '../../../lib/createQuoteAttachment';
import { getMessageUrlRegex } from '../../../lib/getMessageUrlRegex';
import { t } from '../../../lib/i18n';
import { SubscriptionsCachedStore } from '../../cachedStores/SubscriptionsCachedStore';
import { Messages, Rooms, Subscriptions } from '../../stores';
import EnterE2EPasswordModal from '../../views/e2e/EnterE2EPasswordModal';
import SaveE2EPasswordModal from '../../views/e2e/SaveE2EPasswordModal';
import { absoluteUrl } from '../absoluteUrl';
import * as banners from '../banners';
import type { LegacyBannerPayload } from '../banners';
import { baseURI } from '../baseURI';
import { getSearchIndexBackend } from '../e2eeSearch/desktopSearchIndexBackend';
import { roomMessageDeletes } from '../e2eeSearch/roomMessageDeletes';
import { applyDeleteMessageBulkToSearchIndex } from '../e2eeSearch/searchIndexDeletes';
import { createSearchIndexDeleteStreams } from '../e2eeSearch/searchIndexDeleteStreams';
import {
	backfillMonthsToMaxAgeMs,
	createSearchIndexRuntime,
	createSyncMessagesFetcher,
	searchIndexTuningFromPreferences,
	toSearchIndexRooms,
} from '../e2eeSearch/searchIndexRuntime';
import { createSearchIndexSession } from '../e2eeSearch/searchIndexSession';
import { createSearchIndexSettingsStore } from '../e2eeSearch/searchIndexSettings';
import { createSearchIndexSyncTimeStore } from '../e2eeSearch/searchIndexSyncTime';
import { createSearchIndexWriter } from '../e2eeSearch/searchIndexWriter';
import { subscriptionRemovals } from '../e2eeSearch/subscriptionRemovals';
import { isDecryptFailed, isDeletionPlaceholder } from '../e2eeSearch/toSearchDoc';
import { getUserAvatarURL } from '../getUserAvatarURL';
import { limitQuoteChain } from '../limitQuoteChain';
import { APIClient } from '../RestApiClient';
import { RoomManager } from '../RoomManager';
import { getDdpSdk } from '../sdk/ddpSdk';
import { STORAGE_KEYS, getStoredItem, removeStoredItem, setStoredItem } from '../sdk/storage';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import { dispatchToastMessage } from '../toast';
import { mapMessageFromApi } from '../utils/mapMessageFromApi';
import { clearDecryptedFilesCache } from './clearDecryptedFilesCache';
import * as Rsa from './crypto/rsa';
import type { E2EEState } from './E2EEState';
import { generatePassphrase } from './helper';
import { Keychain } from './keychain';
import { createLogger } from './logger';
import { E2ERoom } from './rocketchat.e2e.room';

let failedToDecodeKey = false;

const log = createLogger('E2E');

/** Whether both stringified JWKs are of the same RSA pair. The private key alone tells its public one, by the modulus `n`. */
const isKeyPair = (privateKey: string, publicKey: string): boolean => {
	try {
		const { n } = JSON.parse(privateKey);
		return Boolean(n) && n === JSON.parse(publicKey).n;
	} catch {
		return false;
	}
};

type KeyPair = {
	public_key: string | null;
	private_key: string | null;
};

const ROOM_KEY_EXCHANGE_SIZE = 10;

// limitQuoteChain keeps one quote also when the limit is 0 or 1, so the decrypt resolves at least one level.
const getQuoteChainLimit = (): number => Math.max(1, settings.peek<number>('Message_QuoteChainLimit') ?? 2);

class E2E extends Emitter {
	private userId: string | false = false;

	private keychain: Keychain;

	private instancesByRoomId: Record<IRoom['_id'], E2ERoom> = {};

	private db_public_key: string | null | undefined;

	private db_private_key: string | null | undefined;

	public privateKey: Rsa.PrivateKey | undefined;

	public publicKey: string | undefined;

	private keyDistributionInterval: ReturnType<typeof setInterval> | null = null;

	/** Moves on each start and stop of the client, so a key load of an ended session writes no key to memory or storage. */
	private startGeneration = 0;

	private state: E2EEState;

	constructor() {
		super();

		this.on('READY', async () => {
			await this.onE2EEReady();
		});

		this.on('SAVE_PASSWORD', async () => {
			await this.onE2EEReady();
		});

		this.on('DISABLED', () => {
			this.unsubscribeFromSubscriptions?.();
		});

		this.on('NOT_STARTED', () => {
			this.unsubscribeFromSubscriptions?.();
		});

		this.on('ERROR', () => {
			this.unsubscribeFromSubscriptions?.();
		});

		this.setState('NOT_STARTED');
	}

	getState() {
		return this.state;
	}

	isEnabled(): boolean {
		return this.state !== 'DISABLED';
	}

	isReady(): boolean {
		// Save_Password state is also a ready state for E2EE
		return this.state === 'READY' || this.state === 'SAVE_PASSWORD';
	}

	async onE2EEReady() {
		const span = log.span('onE2EEReady');
		const generation = this.startGeneration;

		this.initiateHandshake();

		for (const step of [
			() => this.handleAsyncE2EESuggestedKey(),
			() => this.decryptSubscriptions(),
			() => this.initiateKeyDistribution(),
		]) {
			try {
				await step();
			} catch (error) {
				// A failed request must not leave the session without following its subscriptions.
				span.set('error', error).error('Error while getting ready');
			}

			if (this.isStale(generation)) {
				return;
			}
		}

		this.observeSubscriptions();
	}

	async onSubscriptionChanged(sub: SubscriptionWithRoom): Promise<void> {
		const span = log.span('onSubscriptionChanged').set('subscription_id', sub._id).set('room_id', sub.rid).set('encrypted', sub.encrypted);
		if (!sub.encrypted && !sub.E2EKey) {
			this.removeInstanceByRoomId(sub.rid);
			return;
		}

		const e2eRoom = await this.getInstanceByRoomId(sub.rid);
		if (!e2eRoom) {
			span.warn('no e2eRoom found');
			return;
		}

		// A suggestion is for a member without the room key.
		if (sub.E2ESuggestedKey && !sub.E2EKey) {
			if (await e2eRoom.importSuggestedKey(sub.E2ESuggestedKey)) {
				await this.acceptSuggestedKey(sub.rid);
				e2eRoom.keyReceived();
			} else {
				span.warn('rejected');
				await this.rejectSuggestedKey(sub.rid);
			}
		}

		if (sub.encrypted) {
			e2eRoom.resume();
		} else {
			e2eRoom.pause();
		}

		// Cover private groups and direct messages
		if (!e2eRoom.isSupportedRoomType(sub.t)) {
			e2eRoom.disable();
			return;
		}

		if (sub.E2EKey && e2eRoom.isWaitingKeys() && e2eRoom.isCurrentRoomKey(sub.E2EKey)) {
			e2eRoom.keyReceived();
			return;
		}

		if (!e2eRoom.isReady()) {
			return;
		}

		if (sub.lastMessage?.e2e !== 'done') {
			await e2eRoom.decryptSubscription();
		}
	}

	private unsubscribeFromSubscriptions: (() => void) | undefined;

	observeSubscriptions() {
		const span = log.span('observeSubscriptions');
		this.unsubscribeFromSubscriptions?.();

		this.unsubscribeFromSubscriptions = Subscriptions.useStore.subscribe((state) => {
			const subscriptions = Array.from(state.records.values()).filter((sub) => sub.encrypted || sub.E2EKey);

			const subscribed = new Set(subscriptions.map((sub) => sub.rid));
			const instatiated = new Set(Object.keys(this.instancesByRoomId));
			const excess = instatiated.difference(subscribed);

			if (excess.size) {
				span.info('Unsubscribing from excess instances');
				excess.forEach((rid) => this.removeInstanceByRoomId(rid));
			}

			for (const sub of subscriptions) {
				void this.onSubscriptionChanged(sub);
			}
		});
	}

	setState(nextState: E2EEState) {
		const span = log.span('setState').set('prevState', this.state).set('nextState', nextState);
		const prevState = this.state;

		this.state = nextState;

		span.info(`${prevState} -> ${nextState}`);
		this.emit('E2E_STATE_CHANGED', { prevState, nextState });

		this.emit(nextState);
	}

	async handleAsyncE2EESuggestedKey() {
		const span = log.span('handleAsyncE2EESuggestedKey');
		const subs = Subscriptions.state.filter((sub) => typeof sub.E2ESuggestedKey !== 'undefined');
		await this.handleSubscriptions(
			subs.filter((sub) => sub.E2ESuggestedKey && !sub.E2EKey),
			async (sub) => {
				const e2eRoom = await e2e.getInstanceByRoomId(sub.rid);
				span.set('subscription_id', sub._id).set('room_id', sub.rid);

				if (!e2eRoom) {
					return;
				}

				if (sub.E2ESuggestedKey && (await e2eRoom.importSuggestedKey(sub.E2ESuggestedKey))) {
					span.info('importedE2ESuggestedKey');
					await e2e.acceptSuggestedKey(sub.rid);
					e2eRoom.keyReceived();
				} else {
					span.error('invalidE2ESuggestedKey');
					await e2e.rejectSuggestedKey(sub.rid);
				}

				if (sub.encrypted) {
					e2eRoom.resume();
				} else {
					e2eRoom.pause();
				}
			},
		);
		span.info('handledAsyncE2ESuggestedKey');
	}

	private readonly pendingRooms = new Map<IRoom['_id'], Promise<IRoom | null>>();

	/** Resolves to `null` when the session ends before the client has the room. Callers share the wait for a room. */
	private waitForRoom(rid: IRoom['_id']): Promise<IRoom | null> {
		const room = Rooms.state.get(rid);
		if (room) {
			return Promise.resolve(room);
		}

		const pending = this.pendingRooms.get(rid);
		if (pending) {
			return pending;
		}

		const waiting = new Promise<IRoom | null>((resolve) => {
			const settle = (room: IRoom | null) => {
				stopFollowing.forEach((stop) => stop());
				this.pendingRooms.delete(rid);
				resolve(room);
			};
			const stopFollowing = [
				Rooms.useStore.subscribe((state) => {
					const room = state.get(rid);
					if (room) {
						settle(room);
					}
				}),
				this.on('DISABLED', () => settle(null)),
			];
		});
		this.pendingRooms.set(rid, waiting);
		return waiting;
	}

	/** Runs `handle` for each subscription. The ones whose room the client does not have yet are not waited for. */
	private async handleSubscriptions(subscriptions: SubscriptionWithRoom[], handle: (subscription: SubscriptionWithRoom) => Promise<void>) {
		await Promise.all(
			subscriptions.map(async (subscription) => {
				if (Rooms.state.get(subscription.rid)) {
					return handle(subscription);
				}
				handle(subscription).catch((error) => log.span('handleSubscriptions').error('Error handling a subscription', error));
			}),
		);
	}

	async getInstanceByRoomId(rid: IRoom['_id']): Promise<E2ERoom | null> {
		if (!this.userId) {
			return null;
		}

		const generation = this.startGeneration;
		const room = await this.waitForRoom(rid);

		if (!room || this.isStale(generation)) {
			return null;
		}

		if (room.t !== 'd' && room.t !== 'p') {
			return null;
		}

		if (!room.encrypted) {
			return null;
		}

		if (!this.instancesByRoomId[rid] && this.userId) {
			const e2eRoom = new E2ERoom(this.userId, room);
			// A message sent with an old room key decrypts only after the old keys are loaded, so the retry waits for them.
			const emitRoomReady = () => this.emit('E2E_ROOM_READY', rid);
			e2eRoom.on('READY', () => {
				void e2eRoom.whenOldRoomKeysLoaded().then(emitRoomReady, emitRoomReady);
			});
			this.instancesByRoomId[rid] = e2eRoom;
		}

		// When the key was already set and is changed via an update, we update the room instance
		if (
			this.instancesByRoomId[rid].keyID !== undefined &&
			room.e2eKeyId !== undefined &&
			this.instancesByRoomId[rid].keyID !== room.e2eKeyId
		) {
			// KeyID was changed, update instance with new keyID and put room in waiting keys status
			this.instancesByRoomId[rid].onRoomKeyReset(room.e2eKeyId);
		}

		return this.instancesByRoomId[rid] ?? null;
	}

	/**
	 * The room of content that is about to be sent, or `null` to send it without encryption: there is no session, or the room is
	 * not encrypted. Rejects when the session ended meanwhile, because it is then unknown whether the room is encrypted.
	 */
	async getInstanceToSend(rid: IRoom['_id']): Promise<E2ERoom | null> {
		const { userId, startGeneration } = this;
		const e2eRoom = await this.getInstanceByRoomId(rid);
		if (!e2eRoom && userId && this.isStale(startGeneration)) {
			throw new Error('The end-to-end encryption session ended');
		}
		return e2eRoom;
	}

	removeInstanceByRoomId(rid: IRoom['_id']): void {
		delete this.instancesByRoomId[rid];
	}

	private async persistKeys(
		{ public_key, private_key }: KeyPair,
		password: string,
		generation: number,
		{ force }: { force: boolean } = { force: false },
	): Promise<void> {
		if (typeof public_key !== 'string' || typeof private_key !== 'string') {
			throw new Error('Failed to persist keys as they are not strings.');
		}

		const encodedPrivateKey = await this.keychain.encryptKey(private_key, password);

		if (!encodedPrivateKey) {
			throw new Error('Failed to encode private key with provided password.');
		}

		// The request goes out as the account now logged in, which must not get the keys of the previous one.
		if (this.isStale(generation)) {
			throw new Error('The session ended before the keys were sent');
		}

		await sdk.rest.post('/v1/e2e.setUserPublicAndPrivateKeys', {
			public_key,
			private_key: JSON.stringify(encodedPrivateKey),
			force,
		});
	}

	async acceptSuggestedKey(rid: string): Promise<void> {
		await sdk.rest.post('/v1/e2e.acceptSuggestedGroupKey', {
			rid,
		});
	}

	async rejectSuggestedKey(rid: string): Promise<void> {
		await sdk.rest.post('/v1/e2e.rejectSuggestedGroupKey', {
			rid,
		});
	}

	getKeysFromLocalStorage(): KeyPair {
		return {
			public_key: getStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY),
			private_key: getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY),
		};
	}

	private clearStorage(): void {
		removeStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY);
		removeStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY);
		removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
	}

	initiateHandshake() {
		Object.keys(this.instancesByRoomId).map((key) => this.instancesByRoomId[key].handshake());
	}

	openSaveE2EEPasswordModal(randomPassword: string) {
		imperativeModal.open({
			component: SaveE2EPasswordModal,
			props: {
				randomPassword,
				onClose: imperativeModal.close,
				onCancel: () => {
					this.closeAlert();
					imperativeModal.close();
				},
				onConfirm: () => {
					removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
					this.setState('READY');
					dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
					this.closeAlert();
					imperativeModal.close();
				},
			},
		});
	}

	async startClient(userId: string): Promise<void> {
		if (!isSecureContext) {
			throw new Error('E2E encryption can only be enabled in secure contexts (HTTPS)');
		}

		const span = log.span('startClient');
		// A start that failed, for example with no network, can be tried again.
		if (this.userId === userId && this.state !== 'ERROR') {
			return;
		}

		span.info(this.state);

		if (this.userId && this.userId !== userId) {
			// Another user logged in on this page with no logout (login with a token). The stored keys and the saved
			// password are not stored per user, so drop the previous user's session before the new one reads them.
			const stopping = this.stopClient();
			const stoppedGeneration = this.startGeneration;
			await stopping;
			// Another start ran while this one waited for the stop: that start is newer and owns the session.
			if (this.isStale(stoppedGeneration)) {
				return;
			}
		}

		const generation = ++this.startGeneration;
		this.userId = userId;
		this.keychain = new Keychain(userId);

		let { public_key, private_key } = this.getKeysFromLocalStorage();

		await this.loadKeysFromDB(generation);

		// A logout or a start for another user happened while this one waited: that session owns the keys now.
		if (this.isStale(generation)) {
			return;
		}

		// Stored keys that are not the pair the server has belong to another account or were replaced.
		if (!private_key || !this.db_public_key || !isKeyPair(private_key, this.db_public_key)) {
			this.clearStorage();
			private_key = null;
		}
		public_key = this.db_public_key ?? null;

		if (this.db_private_key && !private_key) {
			try {
				this.setState('ENTER_PASSWORD');
				private_key = await this.decodePrivateKey(this.db_private_key);
			} catch (error) {
				if (this.isStale(generation)) {
					return;
				}
				this.userId = false;
				failedToDecodeKey = true;
				this.openAlert({
					title: "Wasn't possible to decode your encryption key to be imported.", // TODO: missing translation
					html: '<div>Your encryption password seems wrong. Click here to try again.</div>', // TODO: missing translation
					modifiers: ['large', 'danger'],
					closable: true,
					icon: 'key',
					action: async () => {
						await this.startClient(userId);
						this.closeAlert();
					},
				});
				return span.error('E2E -> Error decoding private key: ', error);
			}

			if (this.isStale(generation)) {
				return;
			}
		}

		try {
			await this.finishStart({ public_key, private_key }, generation);
		} catch (error) {
			// The session ended meanwhile: the failure belongs to the previous one.
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			throw error;
		}
	}

	private async finishStart({ public_key, private_key }: KeyPair, generation: number): Promise<void> {
		if (public_key && private_key) {
			await this.loadKeys({ public_key, private_key }, generation);
		} else {
			await this.createAndLoadKeys(generation);
		}

		if (this.isStale(generation)) {
			return;
		}

		// Room keys are shared once READY, so the server must have the public key they are encrypted for.
		if (!this.db_public_key || !this.db_private_key) {
			const keys = this.getKeysFromLocalStorage();
			const password = await this.createRandomPassword(generation);
			if (this.isStale(generation)) {
				return;
			}
			await this.persistKeys(keys, password, generation);
			if (this.isStale(generation)) {
				return;
			}
		}

		this.setState('READY');

		const randomPassword = getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
		if (randomPassword) {
			this.setState('SAVE_PASSWORD');
			this.openAlert({
				title: () => t('Save_your_new_E2EE_password'),
				html: () => t('Click_here_to_view_and_save_your_new_E2EE_password'),
				modifiers: ['large'],
				closable: false,
				icon: 'key',
				action: () => this.openSaveE2EEPasswordModal(randomPassword),
			});
		}
	}

	private isStale(generation: number): boolean {
		return generation !== this.startGeneration;
	}

	async stopClient(): Promise<void> {
		const span = log.span('stopClient');
		span.info(this.state);
		this.closeAlert();
		this.startGeneration++;

		// Every E2EE item in storage belongs to this user. The next user on this browser must not read any of them.
		this.clearStorage();
		this.instancesByRoomId = {};
		this.privateKey = undefined;
		this.publicKey = undefined;
		this.db_public_key = undefined;
		this.db_private_key = undefined;
		this.userId = false;
		if (this.keyDistributionInterval) {
			clearInterval(this.keyDistributionInterval);
		}
		this.keyDistributionInterval = null;
		this.pendingSubscriptionKeysRequest = undefined;
		this.setState('DISABLED');
	}

	async changePassword(newPassword: string): Promise<void> {
		const generation = this.startGeneration;
		await this.persistKeys(this.getKeysFromLocalStorage(), newPassword, generation, { force: true });

		if (!this.isStale(generation) && getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)) {
			setStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD, newPassword);
		}
	}

	async loadKeysFromDB(generation = this.startGeneration): Promise<void> {
		const span = log.span('loadKeysFromDB');
		try {
			this.setState('LOADING_KEYS');
			const { public_key, private_key } = await sdk.rest.get('/v1/e2e.fetchMyKeys');

			// The session ended while the request was in flight: these keys belong to the previous user.
			if (this.isStale(generation)) {
				return;
			}

			this.db_public_key = public_key;
			this.db_private_key = private_key;

			span.info('fetched keys from db');
		} catch (error) {
			// The session ended while the request was in flight: the failure belongs to the previous session.
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.error('Error fetching RSA keys: ', error);
			// Stop any process since we can't communicate with the server
			// to get the keys. This prevents new key generation
			throw error;
		}
	}

	async loadKeys(
		{ public_key, private_key }: { public_key: string; private_key: string },
		generation = this.startGeneration,
	): Promise<void> {
		const span = log.span('loadKeys');
		if (this.isStale(generation)) {
			return;
		}
		setStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY, public_key);
		this.publicKey = public_key;

		try {
			const privateKey = await Rsa.importPrivateKey(JSON.parse(private_key));
			if (this.isStale(generation)) {
				return;
			}
			this.privateKey = privateKey;

			setStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, private_key);
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.error('Error importing private key: ', error);
			throw error;
		}
	}

	async createAndLoadKeys(generation = this.startGeneration): Promise<void> {
		const span = log.span('createAndLoadKeys');
		if (this.isStale(generation)) {
			return;
		}
		// Could not obtain public-private keypair from server.
		this.setState('LOADING_KEYS');
		let keyPair;
		try {
			keyPair = await Rsa.generate();
			if (this.isStale(generation)) {
				return;
			}
			this.privateKey = keyPair.privateKey;
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error generating key');
			throw error;
		}

		try {
			const publicKey = await Rsa.exportPublicKey(keyPair.publicKey);
			if (this.isStale(generation)) {
				return;
			}

			this.publicKey = JSON.stringify(publicKey);
			setStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY, JSON.stringify(publicKey));
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error exporting public key');
			throw error;
		}

		try {
			const privateKey = await Rsa.exportPrivateKey(keyPair.privateKey);
			if (this.isStale(generation)) {
				return;
			}

			setStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, JSON.stringify(privateKey));
		} catch (error) {
			if (this.isStale(generation)) {
				return;
			}
			this.setState('ERROR');
			span.set('error', error).error('Error exporting private key');
			throw error;
		}

		await this.requestSubscriptionKeys();
	}

	private pendingSubscriptionKeysRequest: Promise<void> | undefined;

	// The server checks every room in one call, so concurrent callers share the request in flight.
	requestSubscriptionKeys(): Promise<void> {
		if (this.pendingSubscriptionKeysRequest) {
			return this.pendingSubscriptionKeysRequest;
		}

		const request: Promise<void> = sdk.rest
			.post('/v1/e2e.requestSubscriptionKeys')
			.then(() => undefined)
			.finally(() => {
				// After stopClient, a newer request can be in flight. Only the request that set the field clears it.
				if (this.pendingSubscriptionKeysRequest === request) {
					this.pendingSubscriptionKeysRequest = undefined;
				}
			});
		this.pendingSubscriptionKeysRequest = request;

		return request;
	}

	async createRandomPassword(generation = this.startGeneration): Promise<string> {
		const randomPassword = await generatePassphrase();
		if (!this.isStale(generation)) {
			setStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD, randomPassword);
		}
		return randomPassword;
	}

	openEnterE2EEPasswordModal(onEnterE2EEPassword: (password: string) => Promise<void>) {
		const close = () => {
			imperativeModal.close();
		};
		const dismiss = () => {
			this.closeAlert();
			imperativeModal.close();
		};
		imperativeModal.open({
			component: EnterE2EPasswordModal,
			props: {
				onClose: close,
				onCancel: () => {
					failedToDecodeKey = false;
					dispatchToastMessage({ type: 'info', message: t('End_To_End_Encryption_Not_Enabled') });
					dismiss();
				},
				onConfirm: async (password) => {
					await onEnterE2EEPassword(password);
					dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
					dismiss();
				},
			},
		});
	}

	async requestPasswordAlert(validatePassword: (password: string) => Promise<void>): Promise<void> {
		return new Promise((resolve) => {
			const showModal = () =>
				this.openEnterE2EEPasswordModal(async (password) => {
					await validatePassword(password);
					resolve();
				});

			const showAlert = () => {
				this.openAlert({
					title: () => t('Enter_your_E2E_password'),
					html: () => t('Click_here_to_enter_your_password'),
					modifiers: ['large'],
					closable: false,
					icon: 'key',
					action() {
						showModal();
					},
				});
			};

			if (failedToDecodeKey) {
				showModal();
			} else {
				showAlert();
			}
		});
	}

	async requestPasswordModal(validatePassword: (password: string) => Promise<void>): Promise<void> {
		return new Promise((resolve) => {
			this.openEnterE2EEPasswordModal(async (password) => {
				await validatePassword(password);
				resolve();
			});
		});
	}

	async decodePrivateKeyFlow() {
		if (!this.db_private_key) {
			return;
		}

		try {
			let privateKey: string | undefined;
			await this.requestPasswordModal(async (password) => {
				privateKey = await this.keychain.decryptKey(this.db_private_key as string, password);
			});

			if (this.db_public_key && privateKey) {
				await this.loadKeys({ public_key: this.db_public_key, private_key: privateKey });
			} else {
				await this.createAndLoadKeys();
			}
			this.setState('READY');

			dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
		} catch (error) {
			this.setState('ENTER_PASSWORD');
			dispatchToastMessage({ type: 'info', message: t('End_To_End_Encryption_Not_Enabled') });
			throw new Error('E2E -> Error loading keys', { cause: error });
		}
	}

	async decodePrivateKey(privateKey: string): Promise<string> {
		let decryptedKey: string | undefined;
		await this.requestPasswordAlert(async (password) => {
			decryptedKey = await this.keychain.decryptKey(privateKey, password);
		});
		return decryptedKey as string;
	}

	async decryptFileContent(file: IUploadWithUser): Promise<IUploadWithUser> {
		if (!file.rid || !isEncryptedMessageContent(file)) {
			return file;
		}

		const e2eRoom = await this.getInstanceByRoomId(file.rid);

		if (!e2eRoom) {
			return file;
		}

		return e2eRoom.decryptContent(file);
	}

	/**
	 * Returns a function that queues a decrypted message for the search index open now, unless this session ended first.
	 * Call it before the decrypt starts.
	 */
	bindSearchIndex(): (message: IMessage) => void {
		const generation = this.startGeneration;
		const indexDecrypted = e2eSearchIndexWriter.bindToOpenIndex();
		return (message) => {
			if (!this.isStale(generation)) indexDecrypted(message);
		};
	}

	/**
	 * `quoteDepth` is how many levels of quoted message links the decrypt follows. Each level is a request. `depthChecked` is
	 * for the search index crawler, which applies its own depth limit.
	 */
	async decryptMessage(
		message: IMessage | IE2EEMessage,
		{ quoteDepth = getQuoteChainLimit(), depthChecked = false }: { quoteDepth?: number; depthChecked?: boolean } = {},
	): Promise<IMessage> {
		// A deletion placeholder arrives as an update: its old text leaves the search index.
		if (isDeletionPlaceholder(message)) {
			e2eSearchIndexWriter.index(message);
			return message;
		}

		if (!isE2EEMessage(message) || message.e2e === 'done') {
			return message;
		}

		const generation = this.startGeneration;
		const indexDecrypted = e2eSearchIndexWriter.bindToOpenIndex({ depthChecked });
		const e2eRoom = await this.getInstanceByRoomId(message.rid);

		if (!e2eRoom) {
			return message;
		}

		const decryptedMessage = (await e2eRoom.decryptMessage(message)) as IE2EEMessage;

		const decryptedMessageWithQuote = quoteDepth > 0 ? await this.parseQuoteAttachment(decryptedMessage, quoteDepth) : decryptedMessage;

		// The session that started this decrypt ended: its words stay out of the index.
		if (this.isStale(generation)) {
			return decryptedMessageWithQuote;
		}

		indexDecrypted(decryptedMessageWithQuote);
		// The room key is missing: the retry after E2E_ROOM_READY indexes the message, for a chosen room only.
		if (isDecryptFailed(decryptedMessageWithQuote) && getChosenRids().has(message.rid)) e2eSearchIndexRuntime.onDecryptFailed(message);

		return decryptedMessageWithQuote;
	}

	async decryptPinnedMessage(message: IE2EEPinnedMessage) {
		const span = log.span('decryptPinnedMessage');
		const [pinnedMessage] = message.attachments;

		if (!pinnedMessage) {
			span.warn('No pinned message found');
			return message;
		}

		const e2eRoom = await this.getInstanceByRoomId(message.rid);

		if (!e2eRoom) {
			span.warn('No e2eRoom found');
			return message;
		}

		const data = await e2eRoom.decrypt(pinnedMessage.content);

		// TODO(@cardoso): review backward compatibility
		message.attachments[0].text = data.msg;

		span.info('pinned message decrypted');
		return message;
	}

	async decryptSubscription(subscription: SubscriptionWithRoom): Promise<void> {
		const span = log.span('decryptSubscription');
		const e2eRoom = await this.getInstanceByRoomId(subscription.rid);
		span.info(subscription._id);

		if (!e2eRoom) {
			span.warn('no e2eRoom found');
			return;
		}

		if (e2eRoom.isReady()) {
			span.info('e2e room ready');
			await e2eRoom.decryptSubscription();
			return;
		}

		e2eRoom.once('READY', async () => {
			span.info('e2e room ready');
			await e2eRoom.decryptSubscription();
		});
	}

	async decryptSubscriptions(): Promise<void> {
		const subscriptions = Subscriptions.state.filter((subscription) => !!subscription.encrypted);

		await this.handleSubscriptions(subscriptions, (subscription) => this.decryptSubscription(subscription));
	}

	openAlert(config: Omit<LegacyBannerPayload, 'id'>): void {
		banners.open({ id: 'e2e', ...config });
	}

	closeAlert(): void {
		banners.closeById('e2e');
	}

	async parseQuoteAttachment(message: IE2EEMessage, quoteDepth = getQuoteChainLimit()): Promise<IE2EEMessage> {
		if (!message?.msg || quoteDepth <= 0) {
			return message;
		}
		const urls = message.msg.match(getMessageUrlRegex()) || [];

		const siteUrl = settings.peek<string>('Site_Url');

		await Promise.all(
			urls.map(async (url) => {
				if (siteUrl && !url.includes(siteUrl)) {
					return;
				}

				// URLs come from regex-matched message content, so they may be malformed; skip those instead of throwing
				let urlObj: URL;
				try {
					urlObj = new URL(url);
				} catch (error) {
					return;
				}

				const [msgId, ...extraMsgIds] = urlObj.searchParams.getAll('msg');

				// skip if the msg param is missing, empty, or duplicated
				if (!msgId || extraMsgIds.length) {
					return;
				}

				let quotedMessage: Serialized<IMessage>;
				try {
					const getQuotedMessage = await sdk.rest.get('/v1/chat.getMessage', { msgId });
					quotedMessage = getQuotedMessage?.message;
				} catch (error) {
					log.span('parseQuoteAttachment').error('Error getting quoted message', error);
					return;
				}

				if (!quotedMessage) {
					return;
				}

				const decryptedQuoteMessage = await this.decryptMessage(mapMessageFromApi(quotedMessage), { quoteDepth: quoteDepth - 1 });

				message.attachments = message.attachments || [];
				const useRealName = settings.peek('UI_Use_Real_Name');
				const quoteAttachment = createQuoteAttachment(
					decryptedQuoteMessage,
					url,
					useRealName,
					getUserAvatarURL(decryptedQuoteMessage.u.username || '') as string,
				);

				message.attachments.push(limitQuoteChain(quoteAttachment, getQuoteChainLimit()));
			}),
		);

		return message;
	}

	async getSuggestedE2EEKeys(usersWaitingForE2EKeys: Record<IRoom['_id'], { _id: IUser['_id']; public_key: string }[]>) {
		const roomIds = Object.keys(usersWaitingForE2EKeys);
		return Object.fromEntries(
			(
				await Promise.all(
					roomIds.map(async (room) => {
						const e2eRoom = await this.getInstanceByRoomId(room);

						if (!e2eRoom) {
							return;
						}
						const usersWithKeys = await e2eRoom.encryptGroupKeyForParticipantsWaitingForTheKeys(usersWaitingForE2EKeys[room]);

						if (!usersWithKeys?.length) {
							return;
						}

						return [room, usersWithKeys] as const;
					}),
				)
			).filter(isTruthy),
		);
	}

	async getSample(roomIds: string[], limit = 3): Promise<string[]> {
		if (limit === 0) {
			return [];
		}

		const randomRoomIds = sampleSize(roomIds, ROOM_KEY_EXCHANGE_SIZE);

		const sampleIds: string[] = [];
		for (const roomId of randomRoomIds) {
			const e2eroom = await this.getInstanceByRoomId(roomId);
			if (!e2eroom?.hasSessionKey()) {
				continue;
			}

			sampleIds.push(roomId);
		}

		if (!sampleIds.length) {
			return this.getSample(roomIds, limit - 1);
		}

		return sampleIds;
	}

	getUserId(): string {
		if (!this.userId) {
			throw new Error('No userId found');
		}
		return this.userId;
	}

	async initiateKeyDistribution() {
		if (this.keyDistributionInterval) {
			return;
		}

		const predicate = (record: IRoom) =>
			Boolean('usersWaitingForE2EKeys' in record && record.usersWaitingForE2EKeys?.every((user) => user.userId !== this.getUserId()));

		const span = log.span('initiateKeyDistribution');
		const keyDistribution = async () => {
			const roomIds = Rooms.state.filter(predicate).map((room) => room._id);

			if (!roomIds.length) {
				return;
			}

			// Prevent function from running and doing nothing when theres something to do
			const sampleIds = await this.getSample(roomIds);

			if (!sampleIds.length) {
				return;
			}

			try {
				const { usersWaitingForE2EKeys = {} } = await sdk.rest.get('/v1/e2e.fetchUsersWaitingForGroupKey', { roomIds: sampleIds });

				if (!Object.keys(usersWaitingForE2EKeys).length) {
					return;
				}

				const userKeysWithRooms = await this.getSuggestedE2EEKeys(usersWaitingForE2EKeys);

				if (!Object.keys(userKeysWithRooms).length) {
					return;
				}

				await sdk.rest.post('/v1/e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys: userKeysWithRooms });
			} catch (error) {
				return span.error('Error distributing keys', error);
			}
		};

		// The interval is set before the first run ends, so that stopping meanwhile clears it.
		this.keyDistributionInterval = setInterval(keyDistribution, 10000);
		await keyDistribution();
	}
}

export const e2e = new E2E();

const getE2EUserId = () => {
	try {
		return e2e.getUserId();
	} catch {
		return undefined;
	}
};

/** The user's local search settings, which the desktop app keeps. */
export const e2eSearchIndexSettings = createSearchIndexSettingsStore({
	getBackend: getSearchIndexBackend,
	onError: (error) => log.span('searchIndexSettings').error('Error reading the local search settings', error),
});

/**
 * The local search index of decrypted E2EE messages, used only when the user turned it on in the desktop app. See
 * [the feature doc](../../../../../docs/features/e2ee-local-search.md).
 */
export const e2eSearchIndexSession = createSearchIndexSession(
	{
		on: (type, handler) => e2e.on(type, handler),
		getUserId: getE2EUserId,
		getPrivateKey: () => e2e.privateKey,
	},
	{
		getBackend: getSearchIndexBackend,
		isAllowed: () => e2eSearchIndexSettings.get()?.enabled === true,
		onError: (error) => log.span('searchIndexSession').error('Error opening the local search index', error),
	},
);

// The settings load at login, after a reload and when another user logs in on the same page. A logout ends the desktop
// app's binding of the page to the user, so the next login of the same user loads them again.
e2e.on('E2E_STATE_CHANGED', ({ nextState }: { nextState: string }) =>
	e2eSearchIndexSettings.load(nextState === 'DISABLED' ? undefined : getE2EUserId()),
);

/** The workspace of the local search index on this device. */
export const e2eSearchIndexNamespace = absoluteUrl('');

/** When the open search index opened: with a depth limit of 0, the live client indexes only the messages sent after it. */
let searchIndexOpenedAt: number | undefined;
e2eSearchIndexSession.subscribe(() => {
	searchIndexOpenedAt = e2eSearchIndexSession.getActiveBackend() ? Date.now() : undefined;
});

const getSearchIndexMaxAgeMs = () => backfillMonthsToMaxAgeMs(e2eSearchIndexSettings.get()?.backfillMonths);

let chosenRidsOf: ReturnType<typeof e2eSearchIndexSettings.get>;
let chosenRids: ReadonlySet<string> = new Set();

/** The rooms that the user chose to index: the index holds no other room. Built once for each settings change. */
const getChosenRids = (): ReadonlySet<string> => {
	const settings = e2eSearchIndexSettings.get();
	if (settings !== chosenRidsOf) {
		chosenRidsOf = settings;
		chosenRids = new Set(settings?.rooms);
	}
	return chosenRids;
};

/** Sends the decrypted messages to the local search index in batches, only while that index is open. */
export const e2eSearchIndexWriter = createSearchIndexWriter({
	getBackend: () => e2eSearchIndexSession.getActiveBackend(),
	onError: (error) => log.span('searchIndexWriter').error('Error indexing decrypted messages', error),
	onWarn: (message) => log.span('searchIndexWriter').warn(message),
	isRoomSubscribed: (rid) => getChosenRids().has(rid) && Subscriptions.state.find((record) => record.rid === rid) !== undefined,
	getMaxAgeMs: getSearchIndexMaxAgeMs,
	getOpenedAt: () => searchIndexOpenedAt,
	getMaxMessagesPerRoom: () => searchIndexTuningFromPreferences(e2eSearchIndexSettings.get() ?? {}).maxBackfillMessagesPerRoom,
});

roomMessageDeletes.on('deleteMessage', ({ _id, rid }) => {
	if (!getChosenRids().has(rid)) return;
	void e2eSearchIndexWriter.remove([_id]);
});

roomMessageDeletes.on('deleteMessageBulk', (event) => {
	if (!getChosenRids().has(event.rid)) return;
	void applyDeleteMessageBulkToSearchIndex(event, {
		writer: e2eSearchIndexWriter,
		findMessage: (id) => Messages.state.get(id),
	});
});

/** The chosen rooms that the user still has a subscription to. */
const getSubscribedChosenRids = (): Set<string> => {
	const chosen = getChosenRids();
	return new Set(Array.from(Subscriptions.state.records.values(), (sub) => sub.rid).filter((rid) => chosen.has(rid)));
};

/** The rooms whose open room stream already sends their deletes (`roomMessageDeletes`). */
const roomsWithLiveStream = new Set<string>();

const searchIndexDeleteStreams = createSearchIndexDeleteStreams({
	// The rooms past this get their deletes from their next catch-up.
	maxRooms: 50,
	subscribe: (rid, { onDelete, onDeleteBulk }) => {
		const streams = [
			sdk.stream('notify-room', [`${rid}/deleteMessage`], ({ _id }) => onDelete({ _id, rid })),
			sdk.stream('notify-room', [`${rid}/deleteMessageBulk`], (event) => onDeleteBulk(event)),
		];
		return () => streams.forEach((stream) => stream.stop());
	},
	onDelete: ({ _id }) => void e2eSearchIndexWriter.remove([_id]),
	// A room with no open stream has no current copy of its messages: a message that lost its files leaves the index until a sync.
	onDeleteBulk: (event) => void applyDeleteMessageBulkToSearchIndex(event, { writer: e2eSearchIndexWriter, findMessage: () => undefined }),
});

/** Follows the deletes of the indexed rooms with no open room stream, while the index is open. */
const syncSearchIndexDeleteStreams = () => {
	const chosen = e2eSearchIndexSession.getActiveBackend() ? getSubscribedChosenRids() : new Set<string>();
	// The most recently active rooms first: their messages are the likeliest to be deleted.
	const rids = Array.from(Subscriptions.state.records.values())
		.filter(({ rid }) => chosen.has(rid) && !roomsWithLiveStream.has(rid))
		.sort((a, b) => (b.lm?.getTime() ?? 0) - (a.lm?.getTime() ?? 0))
		.map(({ rid }) => rid);
	searchIndexDeleteStreams.sync(new Set(rids));
};

e2eSearchIndexSession.subscribe(syncSearchIndexDeleteStreams);

/** Indexes the history of the chosen encrypted rooms while the local search index is open. */
export const e2eSearchIndexRuntime = createSearchIndexRuntime({
	session: e2eSearchIndexSession,
	syncTime: createSearchIndexSyncTimeStore(e2eSearchIndexNamespace, getE2EUserId),
	writer: e2eSearchIndexWriter,
	syncMessages: createSyncMessagesFetcher({
		baseUrl: baseURI.replace(/\/$/, ''),
		getCredentials: () => APIClient.getCredentials(),
	}),
	// The index leaves quotes out, so the crawler follows no quoted message links.
	decryptMessage: (message) => e2e.decryptMessage(message, { quoteDepth: 0, depthChecked: true }),
	hasRoomKey: async (rid) => !!(await e2e.getInstanceByRoomId(rid))?.hasSessionKey(),
	getRooms: () => {
		const chosen = getChosenRids();
		return toSearchIndexRooms(Subscriptions.state.records.values()).filter(({ rid }) => chosen.has(rid));
	},
	getSubscribedRids: () => getSubscribedChosenRids(),
	whenRoomsReady: () =>
		new Promise<void>((resolve) => {
			if (SubscriptionsCachedStore.useReady.getState()) return resolve();
			const unsubscribe = SubscriptionsCachedStore.useReady.subscribe((ready) => {
				if (!ready) return;
				unsubscribe();
				resolve();
			});
		}),
	getMaxAgeMs: getSearchIndexMaxAgeMs,
	getTuning: () => searchIndexTuningFromPreferences(e2eSearchIndexSettings.get() ?? {}),
	onError: (error) => log.span('searchIndexCrawler').error('Error indexing the history of encrypted rooms', error),
});

/** Adds the room to the rooms that this device indexes, and starts its backfill. Returns false when it was not added. */
export const startIndexingSearchRoom = async (rid: string): Promise<boolean> => {
	if (!(await e2eSearchIndexSettings.indexRoom(rid))) return false;
	e2eSearchIndexRuntime.requestRoomCatchUp(rid);
	return true;
};

e2eSearchIndexSettings.subscribe((previous) => {
	const next = e2eSearchIndexSettings.get();
	e2eSearchIndexSession.recheck();
	// A room removed in the desktop settings loses its rows. A logout or a user switch keeps the index of the user.
	if (previous && next) {
		for (const rid of previous.rooms) {
			if (!next.rooms.includes(rid)) void e2eSearchIndexRuntime.onRoomRemoved(rid);
		}
		const tuningKeys = [
			'backfillMonths',
			'maxMessagesPerRoom',
			'pageSize',
			'pauseSeconds',
			'backoffMinSeconds',
			'backoffMaxSeconds',
		] as const;
		if (tuningKeys.some((key) => previous[key] !== next[key])) e2eSearchIndexRuntime.restartScheduler();
	}
	e2eSearchIndexRuntime.onSettingsChanged();
});

/**
 * The user's encrypted rooms, so that the desktop settings show their names and offer them. A chosen room whose encryption
 * was turned off stays in the list: its index rows are still searched.
 */
const sendSearchIndexRoomNames = () => {
	// Every subscription change calls this: a client with no desktop index or no loaded settings builds no list.
	if (!getSearchIndexBackend() || !e2eSearchIndexSettings.get()) return;
	const chosen = getChosenRids();
	e2eSearchIndexSettings.setRoomNames(
		Array.from(Subscriptions.state.records.values())
			.filter((sub) => sub.encrypted === true || chosen.has(sub.rid))
			.map((sub) => ({ rid: sub.rid, name: sub.fname || sub.name }))
			.sort((a, b) => a.rid.localeCompare(b.rid)),
	);
};

// The rooms that the user left while this client was closed.
subscriptionRemovals.on('removed', ({ rid }) => {
	void e2eSearchIndexRuntime.onRoomRemoved(rid);
});

e2e.on('E2E_ROOM_READY', (rid: string) => {
	e2eSearchIndexRuntime.onRoomKeyReady(rid);
});

// New activity in a room asks for its catch-up.
Subscriptions.useStore.subscribe(() => {
	e2eSearchIndexRuntime.onRoomsChanged();
	sendSearchIndexRoomNames();
	syncSearchIndexDeleteStreams();
});
// The chosen rooms are part of the list.
e2eSearchIndexSettings.subscribe(() => {
	sendSearchIndexRoomNames();
	syncSearchIndexDeleteStreams();
});

// An edit or a delete does not move the room's activity, so opening a room catches it up.
RoomManager.on('opened', (rid) => {
	e2eSearchIndexRuntime.onRoomOpened(rid);
	roomsWithLiveStream.add(rid);
	syncSearchIndexDeleteStreams();
});
RoomManager.on('closed', (rid) => {
	e2eSearchIndexRuntime.onRoomClosed(rid);
	roomsWithLiveStream.delete(rid);
	syncSearchIndexDeleteStreams();
});

{
	const { connection } = getDdpSdk();
	let wentOffline = connection.status !== 'connected';
	connection.on('connection', () => {
		if (connection.status !== 'connected') {
			wentOffline = true;
			return;
		}
		if (!wentOffline) return;
		wentOffline = false;
		e2eSearchIndexRuntime.onReconnect();
	});
}

window.__rocketChatE2E = e2e;

getDdpSdk().account.onLogout(() => {
	void e2e.stopClient();
	void clearDecryptedFilesCache();
});
