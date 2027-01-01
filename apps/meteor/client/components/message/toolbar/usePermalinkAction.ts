import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getPermaLink } from '../../../lib/getPermaLink';
import type { MessageActionConfig, MessageActionContext } from '../../../lib/MessageAction';
import { useUnavailableActionReason } from './useUnavailableActionReason';

export const usePermalinkAction = (
	message: IMessage,
	{ id, context, type, order }: { context: MessageActionContext[]; order: number } & Pick<MessageActionConfig, 'id' | 'type'>,
	{ room }: { room: IRoom },
): MessageActionConfig | null => {
	const { t } = useTranslation();

	const dispatchToastMessage = useToastMessageDispatch();

	const unavailableReason = useUnavailableActionReason('copy-link', message, room);

	return {
		id,
		icon: 'permalink',
		label: 'Copy_link',
		context,
		type,
		async action() {
			try {
				const permalink = await getPermaLink(message._id);
				await navigator.clipboard.writeText(permalink);
				dispatchToastMessage({ type: 'success', message: t('Copied') });
			} catch (e) {
				dispatchToastMessage({ type: 'error', message: e });
			}
		},
		order,
		group: 'menu',
		disabled: !!unavailableReason,
		...(unavailableReason && { tooltip: unavailableReason }),
	};
};
