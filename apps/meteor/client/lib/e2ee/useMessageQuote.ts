import type { IMessage, MessageQuoteAttachment } from '@rocket.chat/core-typings';
import type { MatrixMessage } from '@rocket.chat/e2ee-matrix/MatrixFailures';
import { matrixReplyTarget } from '@rocket.chat/e2ee-matrix/MatrixThread';
import { useSetting, useUserAvatarPath } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { createQuoteAttachment } from '../../../lib/createQuoteAttachment';
import { isMatrixEncryptedMessage, MEGOLM_ALGORITHM } from '../../../lib/isMatrixEncryptedMessage';
import { Subscriptions } from '../../stores/Subscriptions';
import { roomCoordinator } from '../rooms/roomCoordinator';
import { toDisplayMessage } from './toDisplayMessage';
import { useMatrixQuote } from './useMatrixQuote';

const isReadable = (message: MatrixMessage & { ignored?: boolean }): boolean =>
	message.t === 'e2e' &&
	message.e2e === 'done' &&
	isMatrixEncryptedMessage(message) &&
	!message._hidden &&
	!message.ignored &&
	!message.temp &&
	!message.matrixError &&
	(message.matrixText === true || !!message.matrixMedia);

const getReplyTarget = (message: MatrixMessage): string | undefined => {
	const { content, federation } = message;
	if (!isReadable(message) || content?.algorithm !== MEGOLM_ALGORITHM || !federation?.eventId) return;
	return matrixReplyTarget(content['m.relates_to'], federation.eventId);
};

/**
 * The quote of a reply that only names the message it answers.
 * It follows that message, which can arrive, change or be removed after the reply is shown.
 */
export const useMessageQuote = (message: IMessage): MessageQuoteAttachment | undefined => {
	const { t } = useTranslation();
	const eventId = getReplyTarget(message);
	const target = useMatrixQuote(message.rid, eventId);
	const subscription = Subscriptions.useStore((state) => (eventId ? state.find(({ rid }) => rid === message.rid) : undefined));
	const ignored = subscription?.ignored;
	const roomUrl = subscription && roomCoordinator.getURL(subscription.t, { ...subscription, tab: '' });
	const getAvatarPath = useUserAvatarPath();
	const useRealName = useSetting('UI_Use_Real_Name', false);

	return useMemo(() => {
		if (!eventId) return;
		if (!target || !isReadable(target) || ignored?.includes(target.u._id)) {
			return { author_name: '', author_icon: '', message_link: '', text: t('Federation_Matrix_Quote_unavailable') };
		}
		const quoted = { ...toDisplayMessage(target), msg: target.msg || t('Message_with_attachment'), attachments: undefined };
		const { author_name = target.federation?.sender ?? '', ...quote } = createQuoteAttachment(
			quoted,
			roomUrl ? `${roomUrl}?msg=${target._id}` : '',
			useRealName,
			target.u.username ? getAvatarPath(target.u.username) : '',
		);
		return { ...quote, author_name };
	}, [eventId, target, ignored, roomUrl, useRealName, getAvatarPath, t]);
};
