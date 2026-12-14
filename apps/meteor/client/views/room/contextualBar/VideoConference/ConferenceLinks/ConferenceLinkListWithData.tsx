import { usePermission } from '@rocket.chat/ui-contexts';

import { useRoom } from '../../../contexts/RoomContext';
import { useVideoCallStartRefusal } from '../hooks/useVideoCallStartRefusal';
import type { ConferenceLink } from './ConferenceLink';
import ConferenceLinkList from './ConferenceLinkList';
import { useConferenceLinkActions } from './useConferenceLinkActions';
import { usePersistentConferenceRooms } from './usePersistentConferenceRooms';

const NO_LINKS: readonly ConferenceLink[] = [];

const ConferenceLinkListWithData = () => {
	const room = useRoom();
	const { data: links = NO_LINKS, isPending, error } = usePersistentConferenceRooms(room._id);
	// Everyone in a DM manages its links.
	const canManage = usePermission('manage-conference-links', room._id) || room.t === 'd';
	const startRefusal = useVideoCallStartRefusal();
	const actions = useConferenceLinkActions(room._id);

	return (
		<ConferenceLinkList
			links={links}
			loading={isPending}
			error={error ?? undefined}
			canManage={canManage}
			canCreate={canManage && !startRefusal}
			{...actions}
		/>
	);
};

export default ConferenceLinkListWithData;
