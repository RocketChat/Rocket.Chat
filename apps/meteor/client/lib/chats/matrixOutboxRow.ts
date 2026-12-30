import type { IMessage, IUser } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

import type { MessageDeliveryState } from '../../components/message/MessageDelivery';
import type { MatrixPending } from './matrixOutbox';

export type OutboxRow = { message: IMessage; delivery: MessageDeliveryState };

const toDelivery = ({ status, error, cancel, retry, review, reviewed, dismiss }: MatrixPending): MessageDeliveryState => {
	if (status === 'sending') {
		if (!cancel) return { status, actions: [] };
		return { status, notice: 'Federation_Matrix_Send_waiting_devices', actions: [{ label: 'Cancel', onClick: cancel }] };
	}
	if (reviewed) {
		return {
			status: 'review',
			notice: 'Federation_Matrix_Outbox_current_recipients',
			details: reviewed.peers,
			actions: [
				{ label: 'Cancel', onClick: reviewed.cancel },
				{ label: 'Federation_Matrix_Outbox_send_new', primary: true, onClick: reviewed.confirm },
			],
		};
	}
	return {
		status,
		notice: (error ?? 'Federation_Matrix_Send_failed') as TranslationKey,
		actions: [
			review ? { label: 'Federation_Matrix_Outbox_review', onClick: review } : { label: 'Retry', onClick: retry },
			{ label: 'Dismiss', onClick: dismiss },
		],
	};
};

/** Text waiting to be sent, as a message that exists only while it is shown. */
export const toOutboxRow = (entry: MatrixPending, user: Pick<IUser, 'username' | 'name'> | null): OutboxRow => ({
	message: {
		_id: entry.id,
		rid: entry.rid,
		...(entry.tmid && { tmid: entry.tmid, tshow: entry.tshow }),
		msg: entry.text,
		ts: entry.ts,
		_updatedAt: entry.ts,
		u: { _id: entry.uid, username: user?.username ?? '', name: user?.name },
		temp: entry.status === 'sending',
		unread: true,
	},
	delivery: toDelivery(entry),
});
