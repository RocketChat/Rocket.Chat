import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { getMatrixQuote, invalidateMatrixQuote, subscribeMatrixQuote } from '@rocket.chat/e2ee-matrix/MatrixQuoteCache';
import { type QueryCache, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { Messages } from '../../stores/Messages';
import { useChat } from '../../views/room/contexts/ChatContext';
import { useMatrixNotice, visibleMatrixRevision } from '../chats/matrixSendWait';
import type { ThreadMessagesInfiniteData } from '../utils/threadMessageUtils';

const isRoomThread = (key: readonly unknown[], rid: string) => key[0] === 'rooms' && key[1] === rid && key[2] === 'threads';

function findThreadTarget(cache: QueryCache, rid: string, eventId: string) {
	let target: MatrixMessage | undefined;
	const consider = (message: MatrixMessage) => {
		if (message.rid !== rid || message.federation?.eventId !== eventId) return;
		if (!target || (message.federation.replacementRevision ?? 0) > (target.federation?.replacementRevision ?? 0)) target = message;
	};

	for (const { queryKey, state } of cache.getAll()) {
		if (!isRoomThread(queryKey, rid) || !state.data || state.isInvalidated || state.status === 'error') continue;
		if (queryKey[4] === 'main-message') {
			consider(state.data as MatrixMessage);
		} else if (queryKey[4] === 'messages' || queryKey.length === 4) {
			for (const page of (state.data as ThreadMessagesInfiniteData).pages) {
				for (const message of page.items) consider(message);
			}
		}
	}
	return target;
}

/** The message a reply answers, wherever it is loaded. Without an event ID it looks for nothing. */
export const useMatrixQuote = (rid: string, eventId: string | undefined) => {
	const [seen, setSeen] = useState<{ rid: string; eventId: string; id: string }>();
	const timelineId = seen?.rid === rid && seen.eventId === eventId ? seen.id : undefined;
	const timeline = Messages.useStore((state) => {
		if (!eventId) return;
		return timelineId ? state.get(timelineId) : state.find((message) => message.rid === rid && message.federation?.eventId === eventId);
	});
	const cache = useQueryClient().getQueryCache();
	const subscribe = useCallback(
		(notify: () => void) => {
			if (!eventId) return () => undefined;
			return cache.subscribe(({ query, type }) => {
				if ((type === 'updated' || type === 'removed' || type === 'added') && isRoomThread(query.queryKey, rid)) notify();
			});
		},
		[cache, rid, eventId],
	);
	const thread = useSyncExternalStore(subscribe, () => (eventId ? findThreadTarget(cache, rid, eventId) : undefined));
	const missing = eventId && !timeline && !timelineId && !thread ? eventId : undefined;
	const subscribeLookup = useCallback(
		(notify: () => void) => (missing ? subscribeMatrixQuote(rid, missing, notify) : () => undefined),
		[missing, rid],
	);
	const fetched = useSyncExternalStore(subscribeLookup, () => (missing ? getMatrixQuote(rid, missing) : undefined));
	useEffect(() => {
		if (eventId && !missing) invalidateMatrixQuote(rid, eventId);
	}, [missing, rid, eventId]);
	const notice = useMatrixNotice(useChat());

	// Once loaded, a timeline deletion must supersede any stale copy in a closed thread.
	if (eventId && !timelineId && timeline) setSeen({ rid, eventId, id: timeline._id });
	if (timelineId && (timeline?.rid !== rid || timeline.federation?.eventId !== eventId)) return;
	if (timeline?.t === 'rm' || timeline?._hidden || timeline?.ignored) return;

	// Never fall back to an older decrypted revision while the latest edit is unreadable.
	const target =
		!timeline || (thread?.federation?.replacementRevision ?? 0) > (timeline.federation?.replacementRevision ?? 0)
			? (thread ?? fetched)
			: timeline;
	return target && visibleMatrixRevision(target, notice);
};
