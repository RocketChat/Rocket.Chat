import { usePermission } from '@rocket.chat/ui-contexts';

import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkList from './ConferenceLinkList';
import { useConferenceLinkActions } from './useConferenceLinkActions';
import { usePersistentConferenceRooms } from './usePersistentConferenceRooms';
import { useRoom } from '../../../contexts/RoomContext';
import { useVideoCallStartRefusal } from '../hooks/useVideoCallStartRefusal';

const NO_LINKS: readonly ConferenceLink[] = [];

const ConferenceLinkListWithData = () => {
	const room = useRoom();
	const { data: links = NO_LINKS, isPending, error } = usePersistentConferenceRooms(room._id);
	const canManage = usePermission('call-management', room._id);
	const createRefusal = useVideoCallStartRefusal();
	const actions = useConferenceLinkActions(room._id);

	return (
		<ConferenceLinkList
			links={links}
			loading={isPending}
			error={error ?? undefined}
			canManage={canManage}
			createRefusal={createRefusal}
			{...actions}
		/>
	);
};

export default ConferenceLinkListWithData;
