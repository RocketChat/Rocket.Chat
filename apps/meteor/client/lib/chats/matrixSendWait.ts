import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { useSyncExternalStore } from 'react';

import type { ChatAPI } from './ChatAPI';

type EditPreview = { original: IMessage; sessionId: string; ciphertext: string };
type Notice =
	| (EditPreview & { type: 'posting' })
	| (EditPreview & { type: 'edit'; check: () => Promise<boolean> })
	| { type: 'stopped'; reason?: 'recipients' | 'timeout' }
	| { type: 'unavailable' };
const notices = new WeakMap<ChatAPI, Notice>();
const waiting = new WeakMap<ChatAPI, () => void>();
const changes = new Emitter<{ change: void }>();
const subscribe = (listener: () => void) => changes.on('change', listener);

export const getMatrixNotice = (chat: ChatAPI) => notices.get(chat);

export function setMatrixNotice(chat: ChatAPI, notice?: Notice) {
	if (notice) notices.set(chat, notice);
	else if (!notices.delete(chat)) return;
	changes.emit('change');
}

// A sync echo can beat the HTTP response. Hold back only this editor's exact revision, never another edit or a deletion.
export function visibleMatrixRevision(message: IMessage, notice?: Notice): IMessage {
	if (notice?.type !== 'edit' && notice?.type !== 'posting') return message;
	const { original, sessionId, ciphertext } = notice;
	const replacement = message.federation?.replacement;
	if (
		message._id !== original._id ||
		message.rid !== original.rid ||
		message.u._id !== original.u._id ||
		message.t !== 'e2e' ||
		message.e2e !== 'done' ||
		message._hidden ||
		!replacement ||
		message.federation?.eventId !== original.federation?.eventId ||
		replacement.sender !== original.federation?.sender ||
		replacement.content['m.relates_to']?.event_id !== original.federation?.eventId ||
		replacement.content.session_id !== sessionId ||
		replacement.content.ciphertext !== ciphertext
	)
		return message;

	return original;
}

export function useMatrixNotice(chat?: ChatAPI) {
	return useSyncExternalStore(subscribe, () => chat && getMatrixNotice(chat));
}

export function setMatrixSendWait(chat: ChatAPI, cancel?: () => void) {
	if (cancel) waiting.set(chat, cancel);
	else if (!waiting.delete(chat)) return;
	changes.emit('change');
}

export function useMatrixSendWait(chat?: ChatAPI) {
	return useSyncExternalStore(subscribe, () => chat && waiting.get(chat));
}
