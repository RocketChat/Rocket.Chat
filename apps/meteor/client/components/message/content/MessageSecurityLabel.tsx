import type { IMessage } from '@rocket.chat/core-typings';
import { useFormatTime, useUserDisplayName } from '@rocket.chat/ui-client';
import { useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { SecurityLabelDetailsModal, SecurityLabelTag, useSecurityLabelDescription } from '../../ABAC/SecurityLabels';

type MessageSecurityLabelProps = {
	message: Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'u'>;
};

/**
 * A message's security label as the reader sees it, in the marking the workspace chooses, opening its details; "No
 * label" on a message without one.
 */
const MessageSecurityLabel = ({ message }: MessageSecurityLabelProps) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const formatTime = useFormatTime();
	const display = useSetting('ABAC_Security_Labels_Display', 'short');
	const { data: description } = useSecurityLabelDescription(message.securityLabel);

	const meta = message.securityLabelMeta;
	const appliedBySender = !meta || meta.appliedBy._id === message.u._id;
	const appliedBy = useUserDisplayName(appliedBySender ? message.u : { username: meta?.appliedBy.username });

	if (!message.securityLabel) {
		return <SecurityLabelTag text={t('ABAC_No_Label')} />;
	}

	if (!description) {
		return null;
	}

	const marking = display === 'full' ? description.marking : description.portionMarking;
	const openDetails = () =>
		setModal(
			<SecurityLabelDetailsModal
				details={description.details}
				appliedBy={appliedBy}
				appliedAt={meta ? formatTime(meta.appliedAt) : undefined}
				onClose={() => setModal(null)}
			/>,
		);

	return (
		<SecurityLabelTag
			text={marking.text}
			color={description.details.classification?.color ?? marking.bgcolor}
			label={t('ABAC_Security_Label_Show_Details', { marking: description.marking.text })}
			onClick={openDetails}
		/>
	);
};

export default MessageSecurityLabel;
