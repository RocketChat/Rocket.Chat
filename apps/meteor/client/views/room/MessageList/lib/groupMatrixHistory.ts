import { isThreadMainMessage, type IMessage } from '@rocket.chat/core-typings';

import { MEGOLM_ALGORITHM } from '../../../../../lib/isMatrixEncryptedMessage';
import type { MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import type { MissingKeyReason } from '../../../../lib/e2ee/matrix/MatrixWithheld';
import { isMessageNewDay } from './isMessageNewDay';

export type MatrixGap = { reason: MissingKeyReason | 'away'; count: number };

type HistoryBoundaries = {
	firstUnreadMessageId?: string;
	messageJumpParam?: string | null;
	ignored?: string[];
	selecting?: boolean;
	away?: ReadonlySet<string>;
};

export const missingKey = (message: MatrixMessage & { ignored?: boolean }, ignored?: string[]): MissingKeyReason | undefined => {
	if (
		message.e2e !== 'pending' ||
		message.t !== 'e2e' ||
		message.content?.algorithm !== MEGOLM_ALGORITHM ||
		message.tmid ||
		isThreadMainMessage(message) ||
		message.groupable === false ||
		message.ignored ||
		ignored?.includes(message.u._id)
	) {
		return;
	}

	switch (message.matrixError) {
		case 'delayed':
		case 'history':
		case 'before-reset':
		case 'not-backed-up':
		case 'recovery':
		case 'blocked':
		case 'unavailable':
		case 'denied':
		case 'unverified':
			return message.matrixError;
	}
};

/** Keep every original event available to decryption, pagination and selection. Only the rendered rows collapse. */
export const groupMatrixHistory = (
	source: IMessage[],
	{ firstUnreadMessageId, messageJumpParam, ignored, selecting, away }: HistoryBoundaries,
) => {
	let rows: IMessage[] | undefined;
	let gaps: Map<number, MatrixGap> | undefined;
	let gap: MatrixGap | undefined;
	if (!selecting) {
		for (let index = 0; index < source.length; index++) {
			const message = source[index];
			const key = missingKey(message, ignored);
			const reason = key && message.federation && away?.has(message.federation.eventId) ? 'away' : key;
			const previous = source[index - 1];
			if (
				gap &&
				gap.reason === reason &&
				message._id !== firstUnreadMessageId &&
				message._id !== messageJumpParam &&
				message.rid === previous.rid &&
				!isMessageNewDay(message, previous) &&
				(message.u._id === previous.u._id ||
					reason === 'away' ||
					reason === 'delayed' ||
					reason === 'history' ||
					reason === 'before-reset' ||
					reason === 'not-backed-up' ||
					reason === 'recovery')
			) {
				rows ??= source.slice(0, index);
				gap.count++;
				continue;
			}

			gap = reason ? { reason, count: 1 } : undefined;
			if (gap) {
				gaps ??= new Map();
				gaps.set(rows?.length ?? index, gap);
			}
			rows?.push(message);
		}
	}
	return { messages: rows ?? source, gaps };
};
