import { ContextualbarDialog, ContextualbarSkeleton } from '@rocket.chat/ui-client';
import { useRoomToolbox, useSetting } from '@rocket.chat/ui-contexts';

import AbacAttributesInfo from './AbacAttributesInfo';
import AbacAttributesManage from './AbacAttributesManage';
import AbacSecurityLabelsManage from './AbacSecurityLabelsManage';
import { useAssignableAttributes } from '../../../../components/ABAC/AbacRoomCreation';
import { ABAC_ATTRIBUTES_MANAGE_CONTEXT, ABAC_ATTRIBUTES_TAB, ABAC_SECURITY_LABELS_MANAGE_CONTEXT } from '../../../../lib/constants';
import { useRoom } from '../../contexts/RoomContext';

const AbacAttributesContextualBar = () => {
	const room = useRoom();
	const workspaceLabelsOn = useSetting('ABAC_Security_Labels_Enabled', false);
	const { context, openTab, closeTab } = useRoomToolbox();
	const { data: assignable, isPending } = useAssignableAttributes({ rid: room._id });
	const requiredKeys = assignable?.requiredKeys ?? [];

	if (isPending) {
		return <ContextualbarSkeleton onClose={closeTab} />;
	}

	const showInfo = () => openTab(ABAC_ATTRIBUTES_TAB, '');
	const labelsOffered = workspaceLabelsOn && Boolean(assignable?.policy);

	if (labelsOffered && context === ABAC_SECURITY_LABELS_MANAGE_CONTEXT) {
		return (
			<ContextualbarDialog onClose={closeTab}>
				<AbacSecurityLabelsManage key={room._id} room={room} onBack={showInfo} onClose={closeTab} onSaved={showInfo} />
			</ContextualbarDialog>
		);
	}

	return (
		<ContextualbarDialog onClose={closeTab}>
			{context === ABAC_ATTRIBUTES_MANAGE_CONTEXT ? (
				<AbacAttributesManage
					key={room._id}
					room={room}
					requiredKeys={requiredKeys}
					onBack={showInfo}
					onClose={closeTab}
					onSaved={showInfo}
				/>
			) : (
				<AbacAttributesInfo
					attributes={room.abacAttributes ?? []}
					requiredKeys={requiredKeys}
					assignable={assignable?.attributes}
					policy={assignable?.policy}
					isTeam={!!room.teamMain}
					{...(labelsOffered && {
						securityLabelsEnabled: Boolean(room.securityLabels?.enabled),
						onManageLabels: () => openTab(ABAC_ATTRIBUTES_TAB, ABAC_SECURITY_LABELS_MANAGE_CONTEXT),
					})}
					onManage={() => openTab(ABAC_ATTRIBUTES_TAB, ABAC_ATTRIBUTES_MANAGE_CONTEXT)}
					onClose={closeTab}
				/>
			)}
		</ContextualbarDialog>
	);
};

export default AbacAttributesContextualBar;
