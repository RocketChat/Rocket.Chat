import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { useMemo, useSyncExternalStore } from 'react';

import { MEGOLM_ALGORITHM } from '../../../lib/isMatrixEncryptedMessage';
import { MatrixSealedAudienceChangedError } from '../e2ee/matrix/MatrixFailures';

export type MatrixPending = {
	id: string;
	rid: string;
	uid: string;
	tmid?: string;
	tshow?: boolean;
	text: string;
	ts: Date;
	status: 'sending' | 'failed';
	error?: string;
	cancel?: () => void;
	retry: () => void;
	review?: () => void;
	reviewed?: { peers: readonly string[]; confirm: () => void; cancel: () => void };
	dismiss: () => void;
};

type ReviewedSend = {
	peers: readonly string[];
	send: (delivery: MatrixDelivery) => Promise<'settled' | 'posted'>;
};

export type MatrixSealed = {
	id: string;
	ts: number;
	sessionId: string;
	review: (current: () => boolean) => Promise<ReviewedSend | undefined>;
	ciphertext: string;
	forget: () => Promise<void>;
	retry: (current: () => boolean) => Promise<'settled' | 'posted'>;
};

export type MatrixDelivery = {
	uid: string;
	ts: number;
	current: () => boolean;
	wait: (cancel?: () => void) => void;
	posting: (sealed: MatrixSealed) => void;
};

type Submission = Pick<MatrixPending, 'id' | 'rid' | 'uid' | 'tmid' | 'tshow' | 'text'>;
type Entry = {
	row: MatrixPending;
	sealed?: MatrixSealed;
	remove: () => void;
};

// In-memory previews never enter message history or the draft store.
const entries = new Map<string, Entry>();
const tails = new Map<string, Promise<void>>();
const changes = new Emitter<{ change: void }>();
const subscribe = (listener: () => void) => changes.on('change', listener);
let snapshot: readonly MatrixPending[] = [];
const getSnapshot = () => snapshot;

function publish() {
	snapshot = Array.from(entries.values(), ({ row }) => row);
	changes.emit('change');
}

export function useMatrixOutbox(rid: string, tmid?: string) {
	const rows = useSyncExternalStore(subscribe, getSnapshot);
	return useMemo(() => rows.filter((row) => row.rid === rid && (row.tmid === tmid || (!tmid && row.tshow))), [rows, rid, tmid]);
}

function forget(sealed: MatrixSealed) {
	void sealed.forget().catch(() => console.warn('Matrix outbox cleanup incomplete'));
}

export function clearMatrixOutbox(rid?: string) {
	for (const entry of entries.values()) {
		if (rid && entry.row.rid !== rid) continue;
		// A room removal is final. Component teardown or a soft logout is not.
		if (rid && entry.sealed) forget(entry.sealed);
		entry.remove();
	}
}

export const hasMatrixPending = (id: string) => entries.has(id);

export function confirmMatrixEcho(message: IMessage) {
	const entry = entries.get(message._id);
	if (!entry?.sealed) return;
	const { row, sealed } = entry;
	const { content } = message;
	if (
		message.rid === row.rid &&
		message.tmid === row.tmid &&
		message.u?._id === row.uid &&
		message.federation?.eventId &&
		content?.algorithm === MEGOLM_ALGORITHM &&
		content.session_id === sealed.sessionId &&
		content.ciphertext === sealed.ciphertext
	) {
		forget(sealed);
		entry.remove();
	}
}

// Start authorization on submission, but preserve Enter order within each room. A stream echo can beat the REST response.
export function enqueueMatrixText(
	input: Submission,
	deliver: ((delivery: MatrixDelivery, turn: Promise<void>) => Promise<void>) | { sealed: MatrixSealed; ts: number },
	failure: (error: unknown) => string,
) {
	const { rid } = input;
	let { id } = input;
	if (entries.has(id)) return;
	const restored = typeof deliver === 'function' ? undefined : deliver;
	const ts = restored?.ts ?? Date.now();
	const current = () => entries.get(id) === entry;
	const done = Promise.withResolvers<void>();
	let expiry: number | undefined;
	const remove = () => {
		if (!current()) return;
		entries.delete(id);
		clearTimeout(expiry);
		done.resolve();
		entry.row.cancel?.();
		publish();
	};
	const update = (patch: Partial<MatrixPending>) => {
		if (!current()) return;
		entry.row = { ...entry.row, ...patch };
		publish();
	};
	const delivery: MatrixDelivery = {
		uid: input.uid,
		ts,
		current,
		wait: (cancel) => {
			if (entry.row.cancel !== cancel) update({ cancel });
		},
		posting: (sealed) => {
			if (!current()) return;
			entry.sealed = sealed;
			if (id === sealed.id) return;
			entries.delete(id);
			id = sealed.id;
			entries.set(id, entry);
			update({ id, ts: new Date(sealed.ts), review: undefined });
		},
	};
	const failed = (cause: unknown) => {
		const error = failure(cause);
		const needsReview = cause instanceof MatrixSealedAudienceChangedError || !!entry.row.review;
		update({ status: 'failed', cancel: undefined, error, review: needsReview ? review : undefined, reviewed: undefined });
	};
	const submit = (choice?: ReviewedSend) => {
		const turn = tails.get(rid) ?? Promise.resolve();
		const run = async () => {
			if (!entry.sealed && typeof deliver === 'function') return deliver(delivery, turn);
			await turn;
			if (!current()) return;
			const result = await (choice ? choice.send(delivery) : entry.sealed?.retry(current));
			if (result === 'settled') remove();
		};
		const sent = run().then(() => {
			// Keep the row until the timeline catches up. A closed or disconnected timeline may miss the echo.
			if (current()) expiry = window.setTimeout(remove, 5000);
		}, failed);
		const tail = Promise.all([turn, Promise.race([sent, done.promise])]).then(() => {
			if (tails.get(rid) === tail) tails.delete(rid);
		});
		tails.set(rid, tail);
	};
	const review = () => {
		if (!current() || entry.row.status !== 'failed' || !entry.row.review || entry.row.reviewed || !entry.sealed) return;
		update({ status: 'sending', error: undefined });
		void entry.sealed.review(current).then((choice) => {
			if (!choice) return remove();
			const reviewed = {
				peers: choice.peers,
				cancel: () => {
					if (entry.row.reviewed === reviewed) update({ reviewed: undefined });
				},
				confirm: () => {
					if (!current() || entry.row.reviewed !== reviewed) return;
					update({ status: 'sending', error: undefined, reviewed: undefined });
					submit(choice);
				},
			};
			update({ status: 'failed', error: 'Federation_Matrix_Outbox_sealed_recipients', reviewed });
		}, failed);
	};
	const retry = () => {
		if (!current() || entry.row.status !== 'failed' || entry.row.review) return;
		update({ status: 'sending', error: undefined });
		submit();
	};
	const dismiss = () => {
		if (!current() || entry.row.status !== 'failed' || entry.row.reviewed) return;
		if (!entry.sealed) return remove();
		update({ status: 'sending' });
		void entry.sealed.forget().then(remove, () => update({ status: 'failed', error: 'Federation_Matrix_Outbox_storage' }));
	};
	const entry: Entry = {
		row: {
			...input,
			ts: new Date(ts),
			status: restored ? 'failed' : 'sending',
			retry,
			dismiss,
			...(restored && { error: 'Federation_Matrix_Outbox_unsent' }),
		},
		sealed: restored?.sealed,
		remove,
	};
	entries.set(id, entry);
	publish();
	if (!restored) submit();
}
