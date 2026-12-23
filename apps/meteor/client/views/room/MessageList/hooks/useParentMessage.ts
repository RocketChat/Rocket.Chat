import type { IMessage } from '@rocket.chat/core-typings';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { withDebouncing } from '../../../../../lib/utils/highOrderFunctions';
import { useMatrixNotice, visibleMatrixRevision } from '../../../../lib/chats/matrixSendWait';
import { onClientMessageReceived } from '../../../../lib/onClientMessageReceived';
import { roomsQueryKeys } from '../../../../lib/queryKeys';
import { sdk } from '../../../../lib/SDKClient';
import { mapMessageFromApi } from '../../../../lib/utils/mapMessageFromApi';
import { Messages, Subscriptions } from '../../../../stores';
import { useChat } from '../../contexts/ChatContext';

const MAX_IDS_PER_REQUEST = 100;

const findParentMessage = (() => {
	const waiting: string[] = [];
	let resolve: (resolved: IMessage[] | PromiseLike<IMessage[]>) => void;
	let pending = new Promise<IMessage[]>((r) => {
		resolve = r;
	});

	const getMessages = withDebouncing({ wait: 500 })(async () => {
		const messageIds = [...waiting];
		waiting.length = 0;

		const batches: string[][] = [];
		for (let i = 0; i < messageIds.length; i += MAX_IDS_PER_REQUEST) {
			batches.push(messageIds.slice(i, i + MAX_IDS_PER_REQUEST));
		}

		resolve(
			Promise.all(
				batches.map((ids) =>
					sdk.rest.post('/v1/chat.getMessages', { messageIds: ids }).then(({ messages }) => messages.map((msg) => mapMessageFromApi(msg))),
				),
			).then((results) => results.flat()),
		);

		pending = new Promise<IMessage[]>((r) => {
			resolve = r;
		});
	});

	return async (rid: IMessage['rid'], tmid: IMessage['_id'], signal: AbortSignal) => {
		if (!waiting.includes(tmid)) {
			waiting.push(tmid);
		}
		void getMessages();
		const messages = await pending;
		signal.throwIfAborted();
		const message = messages.find((item) => item._id === tmid && item.rid === rid);
		if (!message) {
			throw new Error(`Message ${tmid} not found`);
		}

		if (message.t !== 'e2e' || message._hidden) {
			return message;
		}
		message.e2e = 'pending';
		return onClientMessageReceived(message);
	};
})();

export const useParentMessage = (rid: IMessage['rid'], mid: IMessage['_id']) => {
	const timeline = Messages.useStore((state) => state.get(mid));
	const notice = useMatrixNotice(useChat());

	// Once the parent has been in the timeline, its removal must not revive a cached preview.
	const [loadedId, setLoadedId] = useState(timeline?._id);
	if (timeline && loadedId !== mid) {
		setLoadedId(mid);
	}

	const missing = !timeline && loadedId !== mid;
	const fallback = useQuery({
		queryKey: roomsQueryKeys.threadPreview(rid, mid),
		queryFn: ({ signal }) => findParentMessage(rid, mid, signal),
		enabled: missing,
		subscribed: missing,
		gcTime: 0,
	});

	const parent = missing && fallback.isSuccess && fallback.fetchStatus === 'idle' ? fallback.data : timeline;
	const ignored = Subscriptions.useStore(
		(state) => missing && parent && state.find((subscription) => subscription.rid === rid)?.ignored?.includes(parent.u._id),
	);
	const visible = parent?.rid === rid && (!parent._hidden || parent.t === 'rm') ? visibleMatrixRevision(parent, notice) : undefined;
	return { data: visible, ignored: ignored || timeline?.ignored, isLoading: missing && fallback.isFetching };
};
