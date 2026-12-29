import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import {
	captureMatrixLogin,
	isPrivateMatrixRoom,
	resolveMatrixRoom,
	type MatrixRoomContext,
	type MatrixSendAttempt,
} from '@rocket.chat/e2ee-matrix/MatrixClient';
import {
	MatrixDirectoryUnavailableError,
	MatrixSealedAudienceChangedError,
	type MatrixMessage,
} from '@rocket.chat/e2ee-matrix/MatrixFailures';
import type { MatrixDelivery } from '@rocket.chat/e2ee-matrix/MatrixOutbox';
import { matrixThreadRoot, matrixThreadTarget, validMatrixEventId } from '@rocket.chat/e2ee-matrix/MatrixThread';

import { t } from '../../../../lib/i18n';
import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import { Messages, Rooms } from '../../../stores';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { queryClient } from '../../queryClient';
import { roomsQueryKeys } from '../../queryKeys';
import { subscribeStoredItem } from '../../sdk/storage';
import { dispatchToastMessage } from '../../toast';
import { getUserId } from '../../user';
import type { ThreadMessagesInfiniteData } from '../../utils/threadMessageUtils';
import type { ChatAPI } from '../ChatAPI';
import { setMatrixSendWait } from '../matrixSendWait';

export class MatrixSendStopped extends Error {
	constructor(readonly reason?: 'recipients' | 'timeout' | 'cancelled') {
		super();
	}
}

// A fresh resolution may authorize the original audience, never a new one.
function sameAudience(first: MatrixRoomContext, next: MatrixRoomContext) {
	return (
		first.deviceId === next.deviceId &&
		first.userId === next.userId &&
		first.roomId === next.roomId &&
		first.deviceRevision === next.deviceRevision &&
		first.membership === next.membership &&
		first.peers.length === next.peers.length &&
		first.peers.every((peer, i) => peer === next.peers[i])
	);
}

function replyTarget(room: IRoom, message: MatrixMessage, thread: MatrixSendAttempt['thread']) {
	if (!message.tmid) {
		const eventId = matrixThreadRoot(room, message);
		if (!thread || (message._id === thread.tmid && eventId === thread.root)) return eventId;
		return;
	}
	const { federation, content } = message;
	if (
		!message._id ||
		message.rid !== room._id ||
		message.temp ||
		message._hidden ||
		message.t !== 'e2e' ||
		message.e2e !== 'done' ||
		(!message.matrixText && !message.matrixMedia) ||
		!federation?.sender ||
		!validMatrixEventId(federation.eventId) ||
		content?.algorithm !== MEGOLM_ALGORITHM
	)
		return;
	const root = matrixThreadTarget(content['m.relates_to'], federation.eventId);
	if (root && (!thread || (message.tmid === thread.tmid && root === thread.root))) return federation.eventId;
}

function cachedReply({ rid, tmid, _id }: IMessage) {
	if (!tmid) return;
	const data = queryClient.getQueryData<ThreadMessagesInfiniteData>(roomsQueryKeys.threadMessages(rid, tmid));
	for (const { items } of data?.pages ?? []) {
		const reply = items.find((item) => item._id === _id);
		if (reply) return reply;
	}
}

// One live submit owns the draft and any encrypted media until it succeeds or returns control to the user.
export class MatrixDraft {
	private readonly login = captureMatrixLogin();

	private readonly uid = getUserId();

	private readonly composer;

	private readonly quotes;

	private readonly files;

	private accepted = 0;

	private readonly attempt: MatrixSendAttempt = {};

	private original?: { eventId?: string; replacement?: string; revision?: number };

	private readonly cachedEdit;

	constructor(
		private readonly chat: ChatAPI,
		private readonly text: string,
		private readonly mid?: string,
		private readonly delivery?: MatrixDelivery,
	) {
		this.composer = chat.composer;
		this.quotes = this.composer?.quotedMessages.get();
		this.files = this.composer?.uploads.get();
		this.cachedEdit = mid ? Messages.state.get(mid) : undefined;
		if (this.cachedEdit) this.checkOriginal(this.cachedEdit);
	}

	checkOriginal(message: IMessage) {
		const eventId = message.federation?.eventId;
		const replacement = message.federation?.replacement?.eventId;
		const revision = message.federation?.replacementRevision;
		if (
			this.original &&
			(eventId !== this.original.eventId || replacement !== this.original.replacement || revision !== this.original.revision)
		) {
			throw new MatrixSendStopped();
		}
		this.original = { eventId, replacement, revision };
	}

	// Bind the submit to the root the user opened, even if authorization or key distribution has to wait.
	async bindThread(room: IRoom, tmid: string, tshow: boolean) {
		const key = roomsQueryKeys.threadMainMessage(room._id, tmid);
		const main = queryClient.getQueryData<IMessage>(key);
		const cached = Messages.state.get(tmid);
		const record = main ?? cached ?? (await this.chat.data.findMessageByID(tmid));
		if (!record || record._id !== tmid || record.rid !== room._id || record.tmid || record._hidden || record.temp) return;
		if (record.t !== 'e2e' && record.content?.algorithm !== MEGOLM_ALGORITHM) return 'clear';
		const message = record.e2e === 'done' ? record : await onClientMessageReceived(record);
		const root = matrixThreadRoot(room, message);
		if (!root) return;
		const revision = message.federation?.replacementRevision;
		const matches = (current: IMessage | undefined, required: boolean) =>
			current
				? current._id === tmid && matrixThreadRoot(room, current) === root && current.federation?.replacementRevision === revision
				: !required;
		const current = () =>
			(this.delivery ? this.delivery.current() : this.chat.composer === this.composer) &&
			matches(Messages.state.get(tmid), !!cached) &&
			matches(queryClient.getQueryData<IMessage>(key), !!main);
		if (!current()) return;

		const data = queryClient.getQueryData<ThreadMessagesInfiniteData>(roomsQueryKeys.threadMessages(room._id, tmid));
		let previous = root;
		let newest = 0;
		for (const { items } of data?.pages ?? []) {
			for (const reply of items) {
				const eventId = reply.federation?.eventId;
				if (
					reply.rid !== room._id ||
					reply.tmid !== tmid ||
					reply.temp ||
					reply._hidden ||
					!validMatrixEventId(eventId) ||
					reply.content?.algorithm !== MEGOLM_ALGORITHM ||
					matrixThreadTarget(reply.content['m.relates_to'], eventId) !== root
				)
					continue;
				const timestamp = reply.ts.getTime();
				if (timestamp >= newest) {
					previous = eventId;
					newest = timestamp;
				}
			}
		}
		this.attempt.thread = { tmid, root, previous, tshow, current };
		return 'encrypted';
	}

	// A prepared quote is a snapshot, not evidence that the event is still available.
	async bindReply(room: IRoom, quote: IMessage) {
		const { thread } = this.attempt;
		const eventId = replyTarget(room, quote, thread);
		if (!eventId) return false;
		const selected = () => {
			if (this.delivery) return this.delivery.current();
			const quotes = this.composer?.quotedMessages.get();
			return this.chat.composer === this.composer && quotes?.length === 1 && quotes[0] === quote;
		};
		if (thread && quote._id === thread.tmid) {
			this.attempt.replyCurrent = selected;
		} else {
			const { _id, tmid } = quote;
			const cached = Messages.state.get(_id);
			const reply = cachedReply(quote);
			const matches = (message: IMessage) => message._id === _id && message.tmid === tmid && replyTarget(room, message, thread) === eventId;
			if (!cached && !reply) {
				const found = await this.chat.data.findMessageByID(_id);
				if (
					!found ||
					found.rid !== room._id ||
					found.content?.algorithm !== MEGOLM_ALGORITHM ||
					!matches(found.e2e === 'done' ? found : await onClientMessageReceived(found))
				)
					return false;
			}
			this.attempt.replyCurrent = () => {
				const current = Messages.state.get(_id);
				const threaded = cachedReply(quote);
				return selected() && (current ? matches(current) : !cached) && (threaded ? matches(threaded) : !reply);
			};
		}
		if (!this.attempt.replyCurrent()) return false;
		this.attempt.replyTo = eventId;
		return true;
	}

	acceptedFile() {
		this.accepted++;
		this.attempt.media = undefined;
		this.attempt.refused = undefined;
	}

	async run<T>(room: IRoom, submit: (context: MatrixRoomContext | undefined) => Promise<T>): Promise<T> {
		let first: MatrixRoomContext | undefined;
		let audience: string | undefined;
		try {
			if (this.mid && !this.cachedEdit) {
				const original = await this.chat.data.findMessageByID(this.mid);
				if (original) this.checkOriginal(original);
			}
			first = await resolveMatrixRoom(room);
			if (first) first.attempt = this.attempt;
			return await submit(first);
		} catch (error) {
			if (!(error instanceof MatrixDirectoryUnavailableError)) throw error;
			audience = first?.audience ?? error.audience;
		}

		if (!audience) throw new MatrixSendStopped();
		return this.recover(room, submit, first, audience);
	}

	private matchesComposer() {
		const { chat, composer, quotes, files } = this;
		if (
			!composer ||
			!quotes ||
			!files ||
			chat.composer !== composer ||
			composer.text !== this.text ||
			chat.currentEditingMessage.getMID() !== this.mid
		)
			return false;
		const current = composer.quotedMessages.get();
		const uploads = composer.uploads.get();
		return (
			current.length === quotes.length &&
			current.every((quote, i) => quote === quotes[i]) &&
			uploads.length === files.length - this.accepted &&
			uploads.every((upload, i) => upload === files[i + this.accepted])
		);
	}

	private async recover<T>(
		room: IRoom,
		submit: (context: MatrixRoomContext) => Promise<T>,
		first: MatrixRoomContext | undefined,
		audience: string,
	): Promise<T> {
		const { chat, composer, quotes, delivery } = this;
		const waiting = delivery ? delivery.wait : (cancel?: () => void) => setMatrixSendWait(chat, cancel);
		const recipientsChanged = () =>
			delivery && this.attempt.refused ? new MatrixSealedAudienceChangedError() : new MatrixSendStopped('recipients');
		const deadline = Date.now() + 60_000;
		const input = !delivery ? composer?.composerRef.current : undefined;
		const stopped = Promise.withResolvers<never>();
		let cancelled = false;
		const stop = (reason?: 'cancelled' | 'timeout') => {
			cancelled = true;
			stopped.reject(new MatrixSendStopped(reason));
		};
		const cancel = () => stop();
		const cancelByUser = () => stop('cancelled');
		const sameRoom = (current?: IRoom) =>
			current &&
			isPrivateMatrixRoom(current) &&
			current._id === room._id &&
			current.t === room.t &&
			current.federation?.mrid === room.federation?.mrid &&
			!current.encrypted &&
			current.federation?.encryption?.algorithm === room.federation?.encryption?.algorithm;
		const unchanged = () => {
			if (
				cancelled ||
				Date.now() >= deadline ||
				!this.login() ||
				!this.uid ||
				getUserId() !== this.uid ||
				!sameRoom(Rooms.state.get(room._id))
			)
				return false;
			if (this.attempt.thread && !this.attempt.thread.current()) return false;
			if (this.attempt.replyCurrent && !this.attempt.replyCurrent()) return false;
			if (this.mid && this.cachedEdit) {
				const edited = Messages.state.get(this.mid);
				if (
					!edited ||
					edited._hidden ||
					edited.federation?.eventId !== this.original?.eventId ||
					edited.federation?.replacement?.eventId !== this.original?.replacement ||
					edited.federation?.replacementRevision !== this.original?.revision
				)
					return false;
			}
			return delivery ? delivery.current() : this.matchesComposer();
		};
		const check = () => {
			if (!unchanged()) throw new MatrixSendStopped(Date.now() >= deadline ? 'timeout' : undefined);
		};
		check();
		const onChange = () => {
			if (!unchanged()) cancel();
		};
		const off = [subscribeStoredItem(onChange), Rooms.useStore.subscribe(onChange)];
		if (!delivery && composer) {
			off.push(
				chat.subscribeToComposer(cancel),
				composer.editing.subscribe(cancel),
				composer.quotedMessages.subscribe(cancel),
				composer.uploads.subscribe(onChange),
			);
		}
		if (this.mid || this.attempt.thread || this.attempt.replyTo || quotes?.length) off.push(Messages.useStore.subscribe(onChange));
		input?.addEventListener('input', cancel);
		window.addEventListener('pagehide', cancel);
		const timeout = setTimeout(() => stop('timeout'), deadline - Date.now());
		let delay = 1000;
		let timer: number | undefined;
		try {
			this.attempt.recovery = {
				stopped: stopped.promise,
				check,
				beforePost: () => {
					check();
					waiting();
				},
			};
			if (!delivery) dispatchToastMessage({ type: 'info', message: t('Federation_Matrix_Send_retrying') });
			for (;;) {
				waiting(cancelByUser);
				const pause = Promise.withResolvers<void>();
				timer = window.setTimeout(pause.resolve, delay);
				await Promise.race([pause.promise, stopped.promise]);
				delay = Math.min(delay * 2, 8000);
				check();
				const current = await chat.data.getRoom();
				if (!sameRoom(current)) throw new MatrixSendStopped();
				try {
					const fresh = await Promise.race([resolveMatrixRoom(current), stopped.promise]);
					check();
					if (delivery && first && (!fresh || first.userId !== fresh.userId || first.deviceId !== fresh.deviceId))
						throw new MatrixSendStopped();
					if (!fresh || fresh.audience !== audience || (first && !sameAudience(first, fresh))) throw recipientsChanged();
					first ??= fresh;
					fresh.attempt = this.attempt;
					return await submit(fresh);
				} catch (error) {
					if (!(error instanceof MatrixDirectoryUnavailableError)) throw error;
					if (error.audience && error.audience !== audience) throw recipientsChanged();
					check();
				}
			}
		} finally {
			waiting();
			clearTimeout(timer);
			clearTimeout(timeout);
			for (const unsubscribe of off) unsubscribe();
			input?.removeEventListener('input', cancel);
			window.removeEventListener('pagehide', cancel);
		}
	}
}
