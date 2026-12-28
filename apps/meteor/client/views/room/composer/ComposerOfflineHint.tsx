import { MessageComposerHint } from '@rocket.chat/ui-composer';
import { useTranslation } from 'react-i18next';

export type ComposerOfflineHintProps = {
	queuedCount: number;
};

/** Tells the user, above the composer, that what they send while offline waits for the connection. */
const ComposerOfflineHint = ({ queuedCount }: ComposerOfflineHintProps) => {
	const { t } = useTranslation();

	return (
		<MessageComposerHint icon='clock' helperText={queuedCount > 0 ? t('Messages_queued_until_online', { count: queuedCount }) : undefined}>
			{t('You_are_offline')}
		</MessageComposerHint>
	);
};

export default ComposerOfflineHint;
