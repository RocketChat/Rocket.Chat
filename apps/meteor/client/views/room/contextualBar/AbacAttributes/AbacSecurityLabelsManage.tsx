import {
	ContextualbarBack,
	ContextualbarClose,
	ContextualbarHeader,
	ContextualbarScrollableContent,
	ContextualbarSkeleton,
	ContextualbarTitle,
} from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import SecurityLabelsForm from './SecurityLabelsForm';
import type { SecurityLabelsPanelProps } from './SecurityLabelsForm';
import AbacErrorCallout from '../../../../components/ABAC/AbacErrorCallout';
import { useSecurityLabelOptions } from '../../../../components/ABAC/SecurityLabels';

/**
 * Turns security labels on or off in a room and sets the label its senders start from.
 */
const AbacSecurityLabelsManage = (props: SecurityLabelsPanelProps) => {
	const { t } = useTranslation();
	const { data: options, isPending, error, refetch, isRefetching } = useSecurityLabelOptions(props.room._id, 'room');

	if (isPending) {
		return <ContextualbarSkeleton onClose={props.onClose} />;
	}

	if (!options) {
		return (
			<>
				<ContextualbarHeader>
					<ContextualbarBack onClick={props.onBack} />
					<ContextualbarTitle>{t('ABAC_Manage_labels')}</ContextualbarTitle>
					<ContextualbarClose onClick={props.onClose} />
				</ContextualbarHeader>
				<ContextualbarScrollableContent>
					<AbacErrorCallout
						error={error}
						fallback='ABAC_Security_Labels_Options_Unavailable'
						onRetry={() => void refetch()}
						retrying={isRefetching}
					/>
				</ContextualbarScrollableContent>
			</>
		);
	}

	return <SecurityLabelsForm {...props} options={options} />;
};

export default AbacSecurityLabelsManage;
