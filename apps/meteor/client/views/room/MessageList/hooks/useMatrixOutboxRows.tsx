import type { IMessage } from '@rocket.chat/core-typings';
import type { ReactElement, RefObject } from 'react';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { VirtualizerHandle } from 'virtua';

import MatrixPendingMessage from '../../../../components/message/MatrixPendingMessage';
import { useMatrixOutbox, type MatrixPending } from '../../../../lib/chats/matrixOutbox';

type OutboxRowsOptions = {
	rid: string;
	tmid?: string;
	messages: readonly IMessage[];
	firstIndex: number;
	follow: boolean;
	isAtBottom: RefObject<boolean | null>;
	virtualizerRef: RefObject<VirtualizerHandle | null>;
};

const emptyRows: ReactElement[] = [];

// A server echo can reach a list before the outbox retires it. Keep pending plaintext out of message history and selection.
function withoutEchoes(outbox: readonly MatrixPending[], messages: readonly IMessage[]) {
	if (!outbox.length || !messages.length) return outbox;
	if (outbox.length === 1) return messages.some((message) => message._id === outbox[0].id) ? [] : outbox;
	const remaining = new Map<string, MatrixPending>();
	for (const entry of outbox) remaining.set(entry.id, entry);
	for (const message of messages) {
		remaining.delete(message._id);
		if (!remaining.size) return [];
	}
	return remaining.size === outbox.length ? outbox : Array.from(remaining.values());
}

export const useMatrixOutboxRows = ({ rid, tmid, messages, firstIndex, follow, isAtBottom, virtualizerRef }: OutboxRowsOptions) => {
	const outbox = useMatrixOutbox(rid, tmid);
	const pending = useMemo(() => withoutEchoes(outbox, messages), [outbox, messages]);
	const previous = useRef(pending);

	// Follow new sends before measurement, but do not steal the scroll position on retries, dismissals or room restoration.
	useLayoutEffect(() => {
		const before = previous.current;
		previous.current = pending;
		const latest = pending.at(-1);
		if (!follow || !latest || before.some((entry) => entry.id === latest.id)) return;
		isAtBottom.current = true;
		virtualizerRef.current?.scrollToIndex(firstIndex + pending.length - 1, { align: 'end' });
	}, [pending, firstIndex, follow, isAtBottom, virtualizerRef]);

	if (!pending.length) return emptyRows;
	return pending.map((entry, index) => (
		<MatrixPendingMessage key={entry.id} entry={entry} previous={pending[index - 1] ?? messages.at(-1)} />
	));
};
