import type { IRoom, ISecurityLabel } from '@rocket.chat/core-typings';
import { useEndpoint, useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import { useQuery } from '@tanstack/react-query';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { SecurityLabelDetailsModal, SecurityLabelTag, useSecurityLabelDescription } from '../../../components/ABAC/SecurityLabels';
import { ABACQueryKeys } from '../../../lib/queryKeys';

export type RoomSecurityMarkingProps = { room: Pick<IRoom, '_id' | 'abacAttributes'> };

/**
 * The room's classification marking beside its name, opening the label's details, for a room limited to a
 * classification while security labels are on (security-labels R21, FMN SREQ-60).
 */
const RoomSecurityMarking = ({ room }: RoomSecurityMarkingProps) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const labelsOn = useSetting('ABAC_Security_Labels_Enabled', false);
	const display = useSetting('ABAC_Security_Labels_Display', 'short');
	const classification = room.abacAttributes?.find(({ key }) => key === 'classification')?.values;
	const getMarking = useEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/marking', { rid: room._id });

	const { data: label } = useQuery({
		queryKey: ABACQueryKeys.roomSecurityMarking(room._id, classification),
		queryFn: async (): Promise<ISecurityLabel | null> => {
			const { label } = await getMarking();
			// The marking depends on what the label marks, not on its dates
			return label ? { policyId: label.policyId, classification: label.classification, categories: label.categories } : null;
		},
		enabled: labelsOn && Boolean(classification?.length),
	});
	const { data: description } = useSecurityLabelDescription(labelsOn && label ? label : undefined);

	if (!labelsOn || !label || !description) {
		return null;
	}

	const marking = display === 'full' ? description.marking : description.portionMarking;
	return (
		<SecurityLabelTag
			text={marking.text}
			color={description.details.classification?.color ?? marking.bgcolor}
			label={t('ABAC_Room_Security_Marking_Show_Details', { marking: description.marking.text })}
			onClick={() => setModal(<SecurityLabelDetailsModal details={description.details} onClose={() => setModal(null)} />)}
		/>
	);
};

export default memo(RoomSecurityMarking);
