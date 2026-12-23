import type { ITranslatedMessage, IMessage, ISubscription } from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import MessageToolbarItem from '../../MessageToolbarItem';
import { useQuoteMessageAction } from '../../useQuoteMessageAction';

export type QuoteMessageActionProps = {
	message: IMessage & Partial<ITranslatedMessage>;
	subscription: ISubscription | undefined;
};

const QuoteMessageAction = ({ message, subscription }: QuoteMessageActionProps) => {
	const { t } = useTranslation();
	const quote = useQuoteMessageAction(message, { subscription });

	if (!quote) {
		return null;
	}

	return <MessageToolbarItem id={quote.id} icon={quote.icon} title={t(quote.label)} onClick={quote.action} />;
};

export default QuoteMessageAction;
