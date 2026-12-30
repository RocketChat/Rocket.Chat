import type { IRoom } from '@rocket.chat/core-typings';
import { Bubble } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { withErrorBoundary } from '../../../components/withErrorBoundary';
import { usePruneWarningMessage } from '../../../hooks/usePruneWarningMessage';
import MessageListNotice from './layout/MessageListNotice';

export type RetentionPolicyWarningProps = { room: IRoom };

const RetentionPolicyWarning = ({ room }: RetentionPolicyWarningProps) => {
	const { t } = useTranslation();

	const message = usePruneWarningMessage(room);

	return (
		<MessageListNotice>
			<Bubble role='alert' aria-live='polite' aria-label={t('Retention_policy_warning_banner')} small secondary>
				{message}
			</Bubble>
		</MessageListNotice>
	);
};

export default withErrorBoundary(RetentionPolicyWarning);
