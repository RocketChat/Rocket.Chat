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
import { STORAGE_KEYS, getStoredItem, removeStoredItem, setStoredItem, subscribeStoredItem } from '../sdk/storage';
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

const log = createLogger('E2E');

type KeyPair = {
	public_key: string | null;
	private_key: string | null;
};

const ROOM_KEY_EXCHANGE_SIZE = 10;

// limitQuoteChain keeps one quote also when the limit is 0 or 1, so the decrypt resolves at least one level.
const getQuoteChainLimit = (): number => Math.max(1, settings.peek<number>('Message_QuoteChainLimit') ?? 2);

class E2E extends Emitter {
	private userId: string | false = false;

	private keychain: Keychain | undefined;

	private instancesByRoomId: Record<IRoom['_id'], E2ERoom> = {};

	private pendingUnlock: { public_key: string; private_key: string } | undefined;

	private closePasswordModal: (() => void) | undefined;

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
			// A confirmation applies to every tab sharing these keys, but a logout must not enable encryption.
			const unsubscribe = subscribeStoredItem(() => {
				if (getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD) || !getStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY)) return;
				this.setState('READY');
				this.closePasswordModal?.();
			});
			this.once('E2E_STATE_CHANGED', unsubscribe);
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
		const session = this.keychain;
		this.initiateHandshake();
		await this.handleAsyncE2EESuggestedKey();
		if (session !== this.keychain) return;
		await this.decryptSubscriptions();
		if (session !== this.keychain) return;
		await this.initiateKeyDistribution();
		if (session === this.keychain) this.observeSubscriptions();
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

		if (sub.E2ESuggestedKey) {
			if (await e2eRoom.importGroupKey(sub.E2ESuggestedKey)) {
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

		if (sub.E2EKey && e2eRoom.isWaitingKeys()) {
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
		await Promise.all(
			subs
				.filter((sub) => sub.E2ESuggestedKey && !sub.E2EKey)
				.map(async (sub) => {
					const e2eRoom = await e2e.getInstanceByRoomId(sub.rid);
					span.set('subscription_id', sub._id).set('room_id', sub.rid);

					if (!e2eRoom) {
						return;
					}

					if (sub.E2ESuggestedKey && (await e2eRoom.importGroupKey(sub.E2ESuggestedKey))) {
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
				}),
		);
		span.info('handledAsyncE2ESuggestedKey');
	}

	private waitForRoom(rid: IRoom['_id']): Promise<IRoom> {
		return new Promise((resolve) => {
			const room = Rooms.state.get(rid);

			if (room) resolve(room);

			const unsubscribe = Rooms.useStore.subscribe((state) => {
				const room = state.get(rid);
				if (room) {
					unsubscribe();
					resolve(room);
				}
			});
		});
	}

	async getInstanceByRoomId(rid: IRoom['_id']): Promise<E2ERoom | null> {
		if (!this.userId || !this.isEnabled()) {
			return null;
		}

		const generation = this.startGeneration;
		const room = await this.waitForRoom(rid);
		if (this.isStale(generation)) return null;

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

	removeInstanceByRoomId(rid: IRoom['_id']): void {
		delete this.instancesByRoomId[rid];
	}

	private async persistKeys(
		{ public_key, private_key }: KeyPair,
		password: string,
		{ force }: { force: boolean } = { force: false },
	): Promise<void> {
		if (typeof public_key !== 'string' || typeof private_key !== 'string') {
			throw new Error('Failed to persist keys as they are not strings.');
		}

		const session = this.keychain;
		if (!session) throw new Error('E2E client not started');
		const encodedPrivateKey = await session.encryptKey(private_key, password);
		if (session !== this.keychain) return;

		if (!encodedPrivateKey) {
			throw new Error('Failed to encode private key with provided password.');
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

	initiateHandshake() {
		Object.keys(this.instancesByRoomId).map((key) => this.instancesByRoomId[key].handshake());
	}

	getSavePasswordProps(randomPassword: string, onClose: () => void, onDone: () => void) {
		const session = this.keychain;
		return {
			randomPassword,
			onClose,
			onCancel: onClose,
			onConfirm: () => {
				if (session !== this.keychain || this.state !== 'SAVE_PASSWORD') return;
				if (randomPassword !== getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)) return;

				removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
				dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
				onDone();
			},
		};
	}

	private openPasswordModal(open: (close: () => void) => { close: () => void }) {
		const close = (): void => {
			if (this.closePasswordModal !== close) return;
			this.closePasswordModal = undefined;
			modal.close();
		};
		const modal = open(close);
		this.closePasswordModal = close;
	}

	openSaveE2EEPasswordModal(randomPassword: string) {
		if (this.state !== 'SAVE_PASSWORD' || randomPassword !== getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)) return;
		this.openPasswordModal((close) =>
			imperativeModal.open({ component: SaveE2EPasswordModal, props: this.getSavePasswordProps(randomPassword, close, close) }),
		);
	}

	async startClient(userId: string): Promise<void> {
		if (!isSecureContext) {
			throw new Error('E2E encryption can only be enabled in secure contexts (HTTPS)');
		}

		if (this.userId === userId && this.isEnabled() && this.state !== 'ERROR') return;
		// The stored keys belong to the previous account even if native encryption was temporarily disabled.
		if (this.userId && this.userId !== userId) this.stopClient();

		this.startGeneration++;
		this.userId = userId;
		const session = new Keychain(userId);
		this.keychain = session;
		this.setState('LOADING_KEYS');

		try {
			const stored = this.getKeysFromLocalStorage();
			const remote = await sdk.rest.get('/v1/e2e.fetchMyKeys');
			if (session !== this.keychain) return;

			const publicKey = stored.public_key || remote.public_key;
			if (remote.private_key && !stored.private_key) {
				if (!publicKey) throw new Error('Missing E2E public key');
				this.pendingUnlock = { public_key: publicKey, private_key: remote.private_key };
				this.setState('ENTER_PASSWORD');
				return;
			}

			if (publicKey && stored.private_key) {
				const imported = await Rsa.importPrivateKey(JSON.parse(stored.private_key));
				if (session !== this.keychain) return;
				this.loadKeys(publicKey, stored.private_key, imported);
			} else {
				await this.createAndLoadKeys(session);
				if (session !== this.keychain) return;
			}

			if (!remote.public_key || !remote.private_key) {
				const password = await generatePassphrase();
				if (session !== this.keychain) return;
				setStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD, password);
				await this.persistKeys(this.getKeysFromLocalStorage(), password);
				if (session !== this.keychain) return;
			}

			this.setState(getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD) ? 'SAVE_PASSWORD' : 'READY');
		} catch (error) {
			if (session !== this.keychain) return;
			this.setState('ERROR');
			log.span('startClient').error('Error loading E2E keys', error);
			throw error;
		}
	}

	private isStale(generation: number): boolean {
		return generation !== this.startGeneration;
	}

	disableClient(): void {
		this.startGeneration++;
		this.keychain = undefined;
		this.pendingUnlock = undefined;
		this.closePasswordModal?.();
		this.instancesByRoomId = {};
		this.privateKey = undefined;
		this.publicKey = undefined;
		if (this.keyDistributionInterval) {
			clearInterval(this.keyDistributionInterval);
		}
		this.keyDistributionInterval = null;
		this.pendingSubscriptionKeysRequest = undefined;
		this.setState('DISABLED');
	}

	stopClient(): void {
		this.userId = false;
		this.disableClient();
		removeStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY);
		removeStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY);
		removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
	}

	async changePassword(newPassword: string): Promise<void> {
		const session = this.keychain;
		await this.persistKeys(this.getKeysFromLocalStorage(), newPassword, { force: true });

		if (session === this.keychain && getStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD)) {
			setStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD, newPassword);
		}
	}

	private loadKeys(publicKey: string, privateKey: string, imported: Rsa.PrivateKey): void {
		setStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY, publicKey);
		setStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, privateKey);
		this.publicKey = publicKey;
		this.privateKey = imported;
	}

	private async createAndLoadKeys(session: Keychain): Promise<void> {
		const keyPair = await Rsa.generate();
		if (session !== this.keychain) return;
		const publicKey = await Rsa.exportPublicKey(keyPair.publicKey);
		const privateKey = await Rsa.exportPrivateKey(keyPair.privateKey);
		if (session !== this.keychain) return;
		this.loadKeys(JSON.stringify(publicKey), JSON.stringify(privateKey), keyPair.privateKey);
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

	getEnterPasswordProps(onClose: () => void, onDone: () => void) {
		const pending = this.pendingUnlock;
		const session = this.keychain;
		return {
			onClose,
			onCancel: () => {
				dispatchToastMessage({ type: 'info', message: t('End_To_End_Encryption_Not_Enabled') });
				onClose();
			},
			onConfirm: async (password: string, signal: AbortSignal) => {
				if (!session || !pending || pending !== this.pendingUnlock || signal.aborted) return;
				const privateKey = await session.decryptKey(pending.private_key, password);
				if (pending !== this.pendingUnlock || signal.aborted) return;
				const imported = await Rsa.importPrivateKey(JSON.parse(privateKey));
				if (pending !== this.pendingUnlock || signal.aborted) return;

				this.loadKeys(pending.public_key, privateKey, imported);
				this.pendingUnlock = undefined;
				this.setState('READY');
				dispatchToastMessage({ type: 'success', message: t('E2E_encryption_enabled') });
				onDone();
			},
		};
	}

	decodePrivateKeyFlow() {
		if (!this.pendingUnlock) return;
		this.openPasswordModal((close) =>
			imperativeModal.open({ component: EnterE2EPasswordModal, props: this.getEnterPasswordProps(close, close) }),
		);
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

		await Promise.all(
			subscriptions.map(async (subscription) => {
				await this.decryptSubscription(subscription);
			}),
		);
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
		// oxlint-disable-next-line typescript/no-unsafe-return -- typing the pairs exposes `key: string | undefined` (encryptGroupKeyForParticipant can fail), which the endpoint type does not accept
		return Object.fromEntries(
			(
				await Promise.all(
					roomIds.map(async (room) => {
						const e2eRoom = await this.getInstanceByRoomId(room);

						if (!e2eRoom) {
							return;
						}
						const usersWithKeys = await e2eRoom.encryptGroupKeyForParticipantsWaitingForTheKeys(usersWaitingForE2EKeys[room]);

						if (!usersWithKeys) {
							return;
						}

						return [room, usersWithKeys];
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
		if (!this.userId || !this.isEnabled()) {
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

		const session = this.keychain;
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

			const { usersWaitingForE2EKeys = {} } = await sdk.rest.get('/v1/e2e.fetchUsersWaitingForGroupKey', { roomIds: sampleIds });

			if (!Object.keys(usersWaitingForE2EKeys).length) {
				return;
			}

			const userKeysWithRooms = await this.getSuggestedE2EEKeys(usersWaitingForE2EKeys);

			if (!Object.keys(userKeysWithRooms).length) {
				return;
			}

			try {
				await sdk.rest.post('/v1/e2e.provideUsersSuggestedGroupKeys', { usersSuggestedGroupKeys: userKeysWithRooms });
			} catch (error) {
				return span.error('provideUsersSuggestedGroupKeys', error);
			}
		};

		// Run first call right away, then schedule for 10s in the future
		await keyDistribution();
		if (session === this.keychain && !this.keyDistributionInterval) {
			this.keyDistributionInterval = setInterval(keyDistribution, 10000);
		}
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
	e2e.stopClient();
	void clearDecryptedFilesCache();
});
