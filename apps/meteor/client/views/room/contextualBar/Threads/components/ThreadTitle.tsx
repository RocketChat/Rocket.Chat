import type { IThreadMainMessage } from '@rocket.chat/core-typings';
import { ContextualbarTitle } from '@rocket.chat/ui-client';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useRoomSubscription } from '../../../contexts/RoomContext';
import { useNormalizedThreadTitleHtml } from '../hooks/useNormalizedThreadTitleHtml';

export type ThreadTitleProps = {
	mainMessage: IThreadMainMessage;
};

const ThreadTitle = ({ mainMessage }: ThreadTitleProps) => {
	const { t } = useTranslation();
	const subscription = useRoomSubscription();
	const ignoredUser = Boolean(subscription?.ignored?.includes(mainMessage.u._id));
	const html = useNormalizedThreadTitleHtml(mainMessage);

	const innerHTML = useMemo(() => ({ __html: html }), [html]);

	if (ignoredUser) {
		return <ContextualbarTitle>{t('Message_Ignored')}</ContextualbarTitle>;
	}

	return <ContextualbarTitle dangerouslySetInnerHTML={innerHTML} />;
};

export default ThreadTitle;
