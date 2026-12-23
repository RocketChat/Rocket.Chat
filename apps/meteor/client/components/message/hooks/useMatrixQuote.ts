import { type QueryCache, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { useMatrixNotice, visibleMatrixRevision } from '../../../lib/chats/matrixSendWait';
import type { MatrixMessage } from '../../../lib/e2ee/matrix/MatrixFailures';
import { getMatrixQuote, invalidateMatrixQuote, subscribeMatrixQuote } from '../../../lib/e2ee/matrix/MatrixQuoteCache';
import type { ThreadMessagesInfiniteData } from '../../../lib/utils/threadMessageUtils';
import { Messages } from '../../../stores/Messages';
import { useChat } from '../../../views/room/contexts/ChatContext';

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

export const useMatrixQuote = (rid: string, eventId: string) => {
	const [timelineId, setTimelineId] = useState<string>();
	const timeline = Messages.useStore((state) =>
		timelineId ? state.get(timelineId) : state.find((message) => message.rid === rid && message.federation?.eventId === eventId),
	);
	const cache = useQueryClient().getQueryCache();
	const subscribe = useCallback(
		(notify: () => void) =>
			cache.subscribe(({ query, type }) => {
				if ((type === 'updated' || type === 'removed' || type === 'added') && isRoomThread(query.queryKey, rid)) notify();
			}),
		[cache, rid],
	);
	const thread = useSyncExternalStore(subscribe, () => findThreadTarget(cache, rid, eventId));
	const missing = !timeline && !timelineId && !thread;
	const subscribeLookup = useCallback(
		(notify: () => void) => (missing ? subscribeMatrixQuote(rid, eventId, notify) : () => undefined),
		[missing, rid, eventId],
	);
	const fetched = useSyncExternalStore(subscribeLookup, () => (missing ? getMatrixQuote(rid, eventId) : undefined));
	useEffect(() => {
		if (!missing) invalidateMatrixQuote(rid, eventId);
	}, [missing, rid, eventId]);
	const notice = useMatrixNotice(useChat());

	// Once loaded, a timeline deletion must supersede any stale copy in a closed thread.
	if (!timelineId && timeline) setTimelineId(timeline._id);
	if (timelineId && (timeline?.rid !== rid || timeline.federation?.eventId !== eventId)) return;
	if (timeline?.t === 'rm' || timeline?._hidden || timeline?.ignored) return;

	// Never fall back to an older decrypted revision while the latest edit is unreadable.
	const target =
		!timeline || (thread?.federation?.replacementRevision ?? 0) > (timeline.federation?.replacementRevision ?? 0)
			? (thread ?? fetched)
			: timeline;
	return target && visibleMatrixRevision(target, notice);
};
